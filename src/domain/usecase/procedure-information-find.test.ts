import { describe, expect, it, vi } from "vitest";
import { CURRENT_NOTICE_VERSION } from "../consent/notice-version";
import { procedureCreateFromEmployeeEvent } from "./procedure-create-from-employee-event";
import { procedureInformationFind } from "./procedure-information-find";

describe("procedureInformationFind for a join event", () => {
  it("lists a registered birth date after the hire date as missing while the case collects information", async () => {
    const repository = {
      createEmployee: vi.fn(),
      createProcedure: vi.fn(),
      createEmployeeEvent: vi.fn(),
      createDeadline: vi.fn(),
      createDraft: vi.fn(),
      createQuestion: vi.fn(),
      find: vi.fn(),
      findDraft: vi.fn(),
      findEmployee: vi.fn().mockResolvedValue(null),
      findJoinEventPayload: vi.fn(),
      findClientPrefecture: vi.fn().mockResolvedValue(null),
    };
    const employee = {
      displayName: "Test Employee",
      birthDate: "2000-06-01",
      hiredOn: "2000-01-01",
      address: "Test Address",
      employmentType: "Test Employment Type",
      monthlyPayYen: 300000,
      applicableInsurance: "健康保険・厚生年金保険",
    };

    const registration = await procedureCreateFromEmployeeEvent(
      { clientId: "client-1", kind: "join", employee },
      {
        repository: repository as never,
        consent: {
          findLatest: vi.fn().mockResolvedValue({
            clientId: "client-1",
            noticeVersion: CURRENT_NOTICE_VERSION,
            consentedBy: "client-1",
            consentedAt: "now",
          }),
          save: vi.fn(),
        },
        createId: vi.fn().mockReturnValue("id"),
        timestamp: vi.fn().mockReturnValue("now"),
        requesterRole: "client",
      },
    );

    expect(registration.outcome).toBe("collecting_info");
    const procedure = vi.mocked(repository.createProcedure).mock.calls[0]?.[0];
    const event = vi.mocked(repository.createEmployeeEvent).mock.calls[0]?.[0];
    repository.find.mockResolvedValue(procedure);
    repository.findDraft.mockResolvedValue(null);
    repository.findEmployee.mockResolvedValue(vi.mocked(repository.createEmployee).mock.calls[0]?.[0]);
    repository.findJoinEventPayload.mockResolvedValue(event.payload);

    const result = await procedureInformationFind(procedure, { repository: repository as never });

    expect(result.items.find((item) => item.fieldKey === "birthDate")?.value).toBeNull();
  });
});
