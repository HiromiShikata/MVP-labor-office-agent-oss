import { calculateEmployeePremium, UnsupportedPrefectureError } from "../premium/calculate-employee-premium";
import { calculateSocialInsuranceAcquisitionDeadline } from "../procedure/acquisition-deadline";
import { listMissingRequiredFields } from "../procedure/missing-required-fields";
import type { DraftRecord, ProcedureRepository } from "./adapter-interface/repository/procedure-repository";

export type ProcedureDraftEditInput = { procedureCaseId: string; body: unknown; editedBy: string; editedAt: string };
export type ProcedureDraftEditResult =
  | { ok: true; draft: DraftRecord; deadlineOn: string }
  | { ok: false; error: "unsupported_prefecture"; prefecture: string }
  | {
      ok: false;
      error: "not_found" | "not_editable" | "invalid_request" | "invalid_hired_on" | "unsupported_monthly_remuneration" | "missing_required_fields";
      missingFields?: string[];
    };

const stringOrNull = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : null);
const numberOrNull = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

export async function procedureDraftEdit(input: ProcedureDraftEditInput, ports: { repository: ProcedureRepository }): Promise<ProcedureDraftEditResult> {
  const procedure = await ports.repository.find(input.procedureCaseId);
  if (!procedure) return { ok: false, error: "not_found" };
  const draft = await ports.repository.findDraft(procedure.id);
  if (!draft) return { ok: false, error: "not_found" };
  if (procedure.status !== "drafted" || draft.status !== "drafted") return { ok: false, error: "not_editable" };
  if (typeof input.body !== "object" || input.body === null || Array.isArray(input.body)) return { ok: false, error: "invalid_request" };
  const body = input.body as Record<string, unknown>;
  const fields = {
    displayName: stringOrNull(body.displayName),
    address: stringOrNull(body.address),
    employmentType: stringOrNull(body.employmentType),
    hiredOn: stringOrNull(body.hiredOn),
    monthlyPayYen: numberOrNull(body.monthlyPayYen),
    applicableInsurance: stringOrNull(body.applicableInsurance),
    prefecture: stringOrNull(body.prefecture),
    ageYears: numberOrNull(body.ageYears),
  };
  const missingFields = listMissingRequiredFields({
    name: fields.displayName,
    address: fields.address,
    employmentType: fields.employmentType,
    hiredOn: fields.hiredOn,
    monthlyPayYen: fields.monthlyPayYen,
    applicableInsurance: fields.applicableInsurance,
    prefecture: fields.prefecture,
    ageYears: fields.ageYears,
  });
  if (missingFields.length > 0) return { ok: false, error: "missing_required_fields", missingFields };
  const hiredOn = fields.hiredOn as string;
  let deadlineOn: string;
  try {
    deadlineOn = calculateSocialInsuranceAcquisitionDeadline(hiredOn);
  } catch {
    return { ok: false, error: "invalid_hired_on" };
  }
  try {
    calculateEmployeePremium({
      standardRemunerationYen: fields.monthlyPayYen as number,
      prefecture: fields.prefecture as string,
      ageYears: fields.ageYears as number,
      fiscalYearMonth: hiredOn.slice(0, 7),
    });
  } catch (error) {
    if (error instanceof UnsupportedPrefectureError) return { ok: false, error: "unsupported_prefecture", prefecture: error.prefecture };
    return { ok: false, error: "unsupported_monthly_remuneration" };
  }
  const edited = await ports.repository.editDraft({
    procedureCaseId: procedure.id,
    employeeId: procedure.employeeId,
    payload: JSON.stringify(fields),
    deadlineOn,
    employee: {
      displayName: fields.displayName as string,
      hiredOn,
      employmentType: fields.employmentType,
      monthlyPayYen: fields.monthlyPayYen,
      socialInsurance: (fields.applicableInsurance as string).includes("健康") ? 1 : 0,
      employmentInsurance: (fields.applicableInsurance as string).includes("雇用") ? 1 : 0,
    },
    editedBy: input.editedBy,
    editedAt: input.editedAt,
  });
  if (edited === null) return { ok: false, error: "not_editable" };
  return { ok: true, draft: edited, deadlineOn };
}
