import { describe, expect, it, vi } from "vitest";
import { procedureAnswer } from "./procedure-answer";

const answers = {
  gender: "女性",
  monthlyPayYen: "198000",
  employmentType: "正社員",
  address: "東京都杉並区高井戸3-2-1",
  pensionOrPersonalNumber: "1234567890",
  hasDependents: "なし",
};

function ports(overrides: Record<string, unknown> = {}) {
  const procedure = {
    id: "p1",
    clientId: "client-1",
    employeeId: null,
    kind: "social_insurance_acquisition",
    status: "collecting_info",
    eventDate: "2027-01-13",
    createdAt: "now",
  };
  const mocks = {
    find: vi.fn().mockResolvedValue(procedure),
    findDraft: vi.fn().mockResolvedValue({
      id: "d1",
      procedureCaseId: "p1",
      schemaVersion: "shaho-acquisition-v1",
      payloadJson: JSON.stringify({ displayName: "山田太郎", birthDate: "1981-08-15", hiredOn: "2027-01-13" }),
      validationJson: "{}",
      status: "collecting_info",
    }),
    findClientPrefecture: vi.fn().mockResolvedValue("千葉県"),
    createDraft: vi.fn(),
    answer: vi.fn(),
    findDeadline: vi.fn().mockResolvedValue({ id: "dl" }),
    createDeadline: vi.fn(),
    updateStatus: vi.fn(),
    ...overrides,
  };
  return { repository: mocks as never, mocks, createId: vi.fn().mockReturnValue("id") };
}

describe("procedureAnswer completeness", () => {
  it.each([
    { name: "an unsupported prefecture", prefecture: "東京", expectedStatus: "collecting_info" },
    { name: "a supported prefecture", prefecture: "東京都", expectedStatus: "drafted" },
  ])("keeps the draft status correct for $name", async ({ prefecture, expectedStatus }) => {
    const p = ports({ findClientPrefecture: vi.fn().mockResolvedValue(prefecture) });
    const result = await procedureAnswer({ procedureId: "p1", answers: { ...answers, applicableInsurance: "健康保険・厚生年金保険" } }, p);
    expect(result.outcome).toBe("answered");
    expect(vi.mocked(p.mocks.answer)).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({ applicableInsurance: "健康保険・厚生年金保険", monthlyPayYen: "198000" }),
      expect.anything(),
      expectedStatus,
    );
    expect(result.outcome === "answered" ? result.procedure.status : null).toBe(expectedStatus);
    if (expectedStatus === "drafted") expect(vi.mocked(p.mocks.updateStatus)).toHaveBeenCalledWith("p1", "drafted");
    else expect(vi.mocked(p.mocks.updateStatus)).not.toHaveBeenCalled();
  });

  it("keeps the case collecting information until the applicable insurance is answered", async () => {
    const p = ports();
    await procedureAnswer({ procedureId: "p1", answers }, p);
    expect(vi.mocked(p.mocks.answer)).toHaveBeenCalledWith("p1", expect.anything(), expect.anything(), "collecting_info");
    expect(vi.mocked(p.mocks.updateStatus)).not.toHaveBeenCalled();
  });

  it("keeps asking for a birth date when the answered date is after the hire date", async () => {
    const p = ports({
      find: vi.fn().mockResolvedValue({
        id: "p1",
        clientId: "Test Client",
        employeeId: null,
        kind: "social_insurance_acquisition",
        status: "collecting_info",
        eventDate: "1990-01-01",
        createdAt: "now",
      }),
      findDraft: vi.fn().mockResolvedValue({
        id: "d1",
        procedureCaseId: "p1",
        schemaVersion: "shaho-acquisition-v1",
        payloadJson: JSON.stringify({ displayName: "Test Employee", hiredOn: "1990-01-01" }),
        validationJson: "{}",
        status: "collecting_info",
      }),
    });

    await procedureAnswer(
      {
        procedureId: "p1",
        answers: {
          birthDate: "2000-01-01",
          gender: "男性",
          monthlyPayYen: "198000",
          employmentType: "正社員",
          address: "Test Address",
          pensionOrPersonalNumber: "1234567890",
          hasDependents: "なし",
          applicableInsurance: "Test Insurance",
        },
      },
      p,
    );

    expect(vi.mocked(p.mocks.answer)).toHaveBeenCalledWith("p1", expect.anything(), expect.anything(), "collecting_info");
    const savedValues = vi.mocked(p.mocks.answer).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(savedValues.birthDate).toBeUndefined();
    expect(savedValues.ageYears).toBeUndefined();
    expect(vi.mocked(p.mocks.updateStatus)).not.toHaveBeenCalled();
  });
});
