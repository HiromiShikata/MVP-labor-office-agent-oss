import { describe, expect, it, vi } from "vitest";
import { CURRENT_NOTICE_VERSION } from "../consent/notice-version";
import { procedureCreateFromEmployeeEvent } from "./procedure-create-from-employee-event";
import { procedureInformationFind, procedureValuesFind } from "./procedure-information-find";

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

  it.each([
    { employeePrefecture: "東京都", clientPrefecture: "大阪府", expectedPrefecture: "東京都" },
    { employeePrefecture: undefined, clientPrefecture: "大阪府", expectedPrefecture: "大阪府" },
  ])("uses the employee prefecture before the client prefecture", async ({ employeePrefecture, clientPrefecture, expectedPrefecture }) => {
    const repository = {
      findDraft: vi.fn().mockResolvedValue(null),
      findEmployee: vi.fn().mockResolvedValue({
        id: "employee-1",
        clientId: "client-1",
        displayName: "Test Employee",
        hiredOn: "2026-01-01",
        leftOn: null,
        employmentType: "Test Employment Type",
        monthlyPayYen: 300000,
        socialInsurance: 1,
        employmentInsurance: 0,
        ...(employeePrefecture ? { prefecture: employeePrefecture } : {}),
      }),
      findJoinEventPayload: vi.fn().mockResolvedValue(null),
      findClientPrefecture: vi.fn().mockResolvedValue(clientPrefecture),
    };
    const procedure = {
      id: "procedure-1",
      clientId: "client-1",
      employeeId: "employee-1",
      kind: "social_insurance_acquisition",
      status: "drafted",
      eventDate: "2026-01-01",
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    const values = await procedureValuesFind(procedure, { repository: repository as never });

    expect(values.prefecture).toBe(expectedPrefecture);
  });
});
