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
  return {
    repository: {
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
    } as never,
    createId: vi.fn().mockReturnValue("id"),
  };
}

describe("procedureAnswer completeness", () => {
  it("accepts the applicable insurance answer and completes the draft with it", async () => {
    const p = ports();
    const result = await procedureAnswer({ procedureId: "p1", answers: { ...answers, applicableInsurance: "健康保険・厚生年金保険" } }, p);
    expect(result.outcome).toBe("answered");
    expect(vi.mocked(p.repository.answer)).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({ applicableInsurance: "健康保険・厚生年金保険", monthlyPayYen: "198000" }),
      expect.anything(),
      "drafted",
    );
  });

  it("keeps the case collecting information until the applicable insurance is answered", async () => {
    const p = ports();
    await procedureAnswer({ procedureId: "p1", answers }, p);
    expect(vi.mocked(p.repository.answer)).toHaveBeenCalledWith("p1", expect.anything(), expect.anything(), "collecting_info");
    expect(vi.mocked(p.repository.updateStatus)).not.toHaveBeenCalled();
  });
});
