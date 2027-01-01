import { describe, expect, it, vi } from "vitest";
import type { DraftRecord, ProcedureRecord } from "./adapter-interface/repository/procedure-repository";
import { procedureDetailDescribe } from "./procedure-detail-describe";

const lossEvidence = [
  { title: "健康保険法施行規則", locator: "第29条", body: "事実発生から5日以内に届け出ること。", sourceUrl: "https://laws.e-gov.go.jp/law/215M10000008036" },
];

function draft(payload: Record<string, unknown>): DraftRecord {
  return {
    id: "draft-1",
    procedureCaseId: "procedure-1",
    schemaVersion: "shaho-loss-v1",
    payloadJson: JSON.stringify(payload),
    validationJson: "{}",
    status: "drafted",
  };
}

function ports() {
  return {
    repository: { listQuestions: vi.fn().mockResolvedValue([]) } as never,
    evidence: { findEvidenceByArticles: vi.fn().mockResolvedValue(lossEvidence) },
  };
}

describe("procedureDetailDescribe for a resignation case", () => {
  const procedure: ProcedureRecord = {
    id: "procedure-1",
    clientId: "client-1",
    employeeId: "employee-1",
    kind: "social_insurance_loss",
    status: "drafted",
    eventDate: "2026-09-30",
    createdAt: "2026-09-01T00:00:00.000Z",
    employeeName: "山田太郎",
  };

  it("shows the resignation date, not the hire date, when the employee record has no hire date", async () => {
    const result = await procedureDetailDescribe(
      { procedure, draft: draft({ displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-09-30", lossDate: "2026-10-01" }) },
      ports(),
    );
    expect(result.employee).toEqual({ displayName: "山田太郎", ageYears: null, hiredOn: null, leaveDate: "2026-09-30" });
  });

  it("gives the deadline rule and the 健康保険法施行規則第29条 basis", async () => {
    const result = await procedureDetailDescribe({ procedure, draft: draft({ leaveDate: "2026-09-30", lossDate: "2026-10-01" }) }, ports());
    expect(result.deadlineRule).toBe("事実発生から5日以内");
    expect(result.basis).toEqual([{ title: "健康保険法施行規則", locator: "第29条", body: lossEvidence[0].body, sourceUrl: lossEvidence[0].sourceUrl }]);
  });

  it("keeps the acquisition case's hire date fallback and has no resignation date", async () => {
    const acquisition: ProcedureRecord = { ...procedure, kind: "social_insurance_acquisition", eventDate: "2026-09-30" };
    const result = await procedureDetailDescribe({ procedure: acquisition, draft: draft({ displayName: "山田太郎" }) }, ports());
    expect(result.employee).toEqual({ displayName: "山田太郎", ageYears: null, hiredOn: "2026-09-30", leaveDate: null });
  });
});
