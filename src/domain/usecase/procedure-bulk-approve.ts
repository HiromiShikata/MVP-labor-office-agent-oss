import type { ProcedureRepository } from "./adapter-interface/repository/procedure-repository";
export type ProcedureBulkApproveResult = {
  outcome: "success" | "partial_failure";
  results: Array<{ procedureCaseId: string; status?: string; error?: string; missingFields?: string[] }>;
};
export async function procedureBulkApprove(
  input: { procedureCaseIds: string[]; clientId: string; timestamp: string; approvedBy: string },
  ports: { repository: ProcedureRepository },
): Promise<ProcedureBulkApproveResult> {
  const results: ProcedureBulkApproveResult["results"] = [];
  let failed = false;
  for (const procedureCaseId of input.procedureCaseIds) {
    const row = await ports.repository.findStatus(procedureCaseId);
    if (!row) {
      results.push({ procedureCaseId, error: "not_found" });
      continue;
    }
    if (row.clientId !== input.clientId) {
      results.push({ procedureCaseId, error: "forbidden" });
      continue;
    }
    if (row.status === "submission_waiting") {
      results.push({ procedureCaseId, status: "approved" });
      continue;
    }
    if (row.status !== "drafted") {
      results.push({ procedureCaseId, error: "not_drafted" });
      continue;
    }
    const caseKind = "kind" in row ? row.kind : undefined;
    const validationErrors = "validationErrors" in row && Array.isArray(row.validationErrors) ? row.validationErrors : [];
    if ((caseKind === "social_insurance_loss" || caseKind === undefined) && validationErrors.length > 0) {
      results.push({ procedureCaseId, error: "missing_required_fields", missingFields: validationErrors });
      continue;
    }
    try {
      await ports.repository.approve(procedureCaseId, input.timestamp, input.approvedBy);
      results.push({ procedureCaseId, status: "submission_waiting" });
    } catch {
      failed = true;
      results.push({ procedureCaseId, error: "failed" });
    }
  }
  return { outcome: failed ? "partial_failure" : "success", results };
}
