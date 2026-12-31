import { calculateEmployeePremium } from "../premium/calculate-employee-premium";
import { calculateSocialInsuranceAcquisitionDeadline } from "../procedure/acquisition-deadline";
import { listMissingRequiredFields } from "../procedure/missing-required-fields";
import type { ConsentRepository } from "./adapter-interface/repository/consent-repository";
import type { ProcedureRepository } from "./adapter-interface/repository/procedure-repository";
export type ProcedureCreateFromEmployeeEventResult =
  | {
      outcome: "created";
      procedureCaseId: string;
      deadlineOn?: string;
      premiumBreakdown?: ReturnType<typeof calculateEmployeePremium>;
      draftId?: string;
      missingFields: string[];
      questions?: Array<{ fieldKey: string; label: string; text: string }>;
    }
  | { outcome: "invalid_hired_on" | "unsupported_monthly_remuneration"; missingFields: string[] }
  | { outcome: "collecting_info"; procedureCaseId: string; missingFields: string[]; questions: Array<{ fieldKey: string; label: string; text: string }> }
  | { outcome: "consent_required" | "invalid_procedure_case" };
export type EmployeeEventInput = { clientId: string; kind: "join" | "leave"; leaveDate?: string; procedureCaseId?: string; employee: Record<string, unknown> };
export async function procedureCreateFromEmployeeEvent(
  input: EmployeeEventInput,
  ports: { repository: ProcedureRepository; consent: ConsentRepository; createId: () => string; timestamp: () => string; noticeVersion: string },
): Promise<ProcedureCreateFromEmployeeEventResult> {
  const consent = await ports.consent.findLatest(input.clientId);
  if (!consent || consent.noticeVersion !== ports.noticeVersion) return { outcome: "consent_required" };
  const existing = input.procedureCaseId ? await ports.repository.find(input.procedureCaseId) : null;
  if (
    input.procedureCaseId &&
    (!existing ||
      existing.clientId !== input.clientId ||
      existing.kind !== "social_insurance_acquisition" ||
      existing.status !== "collecting_info" ||
      !existing.employeeId ||
      input.kind !== "join")
  )
    return { outcome: "invalid_procedure_case" };
  const employeeId = existing?.employeeId ?? ports.createId();
  const procedureCaseId = existing?.id ?? ports.createId();
  const timestamp = ports.timestamp();
  const employee = input.employee;
  const employeeRecord = {
    id: employeeId,
    clientId: input.clientId,
    displayName: typeof employee.displayName === "string" ? employee.displayName : "",
    hiredOn: typeof employee.hiredOn === "string" ? employee.hiredOn : null,
    employmentType: typeof employee.employmentType === "string" ? employee.employmentType : null,
    monthlyPayYen: typeof employee.monthlyPayYen === "number" ? employee.monthlyPayYen : null,
    socialInsurance: typeof employee.applicableInsurance === "string" && employee.applicableInsurance.includes("健康") ? 1 : 0,
    employmentInsurance: typeof employee.applicableInsurance === "string" && employee.applicableInsurance.includes("雇用") ? 1 : 0,
  };
  const createEmployee = async () => ports.repository.createEmployee(employeeRecord);
  if (input.kind === "leave") {
    await createEmployee();
    await ports.repository.createProcedure({
      id: procedureCaseId,
      clientId: input.clientId,
      employeeId,
      kind: "social_insurance_loss",
      status: "drafted",
      eventDate: input.leaveDate ?? null,
      createdAt: timestamp,
    });
    await ports.repository.createEmployeeEvent({
      id: ports.createId(),
      clientId: input.clientId,
      employeeId,
      kind: input.kind,
      payload: JSON.stringify(employee),
      createdAt: timestamp,
    });
    return { outcome: "created", procedureCaseId, missingFields: [] };
  }
  const missingFields = listMissingRequiredFields({
    name: typeof employee.displayName === "string" ? employee.displayName : null,
    address: typeof employee.address === "string" ? employee.address : null,
    employmentType: typeof employee.employmentType === "string" ? employee.employmentType : null,
    hiredOn: typeof employee.hiredOn === "string" ? employee.hiredOn : null,
    monthlyPayYen: typeof employee.monthlyPayYen === "number" ? employee.monthlyPayYen : null,
    applicableInsurance: typeof employee.applicableInsurance === "string" ? employee.applicableInsurance : null,
    prefecture: typeof employee.prefecture === "string" ? employee.prefecture : null,
    ageYears: typeof employee.ageYears === "number" ? employee.ageYears : null,
  });
  if (missingFields.length) {
    if (existing) {
      if (!(await ports.repository.resumeEmployeeEvent({ procedureCaseId, employee: employeeRecord }))) return { outcome: "invalid_procedure_case" };
    } else {
      await createEmployee();
      await ports.repository.createEmployeeEvent({
        id: ports.createId(),
        clientId: input.clientId,
        employeeId,
        kind: input.kind,
        payload: JSON.stringify(employee),
        createdAt: timestamp,
      });
      await ports.repository.createProcedure({
        id: procedureCaseId,
        clientId: input.clientId,
        employeeId,
        kind: "social_insurance_acquisition",
        status: "collecting_info",
        eventDate: employeeRecord.hiredOn,
        createdAt: timestamp,
      });
    }
    const labels: Record<string, string> = {
      name: "氏名",
      address: "住所",
      employmentType: "雇用形態",
      hiredOn: "入社日",
      monthlyPayYen: "月額報酬",
      applicableInsurance: "加入保険",
      prefecture: "都道府県",
      ageYears: "年齢",
    };
    return {
      outcome: "collecting_info",
      procedureCaseId,
      missingFields,
      questions: missingFields.map((fieldKey) => ({ fieldKey, label: labels[fieldKey], text: `${labels[fieldKey]}を入力してください。` })),
    };
  }
  let deadlineOn: string;
  try {
    deadlineOn = calculateSocialInsuranceAcquisitionDeadline(employeeRecord.hiredOn as string);
  } catch {
    return { outcome: "invalid_hired_on", missingFields: [] };
  }
  let premiumBreakdown: ReturnType<typeof calculateEmployeePremium>;
  try {
    premiumBreakdown = calculateEmployeePremium({
      standardRemunerationYen: employee.monthlyPayYen as number,
      prefecture: employee.prefecture as string,
      ageYears: employee.ageYears as number,
      fiscalYearMonth: (employee.hiredOn as string).slice(0, 7),
    });
  } catch {
    return { outcome: "unsupported_monthly_remuneration", missingFields: [] };
  }
  const draftId = ports.createId();
  if (existing) {
    const updated = await ports.repository.resumeEmployeeEvent({
      procedureCaseId,
      employee: employeeRecord,
      draft: { id: draftId, payload: JSON.stringify(employee), deadlineId: ports.createId(), deadlineOn },
    });
    if (!updated) return { outcome: "invalid_procedure_case" };
  } else {
    await createEmployee();
    await ports.repository.createEmployeeEvent({
      id: ports.createId(),
      clientId: input.clientId,
      employeeId,
      kind: input.kind,
      payload: JSON.stringify(employee),
      createdAt: timestamp,
    });
    await ports.repository.createProcedure({
      id: procedureCaseId,
      clientId: input.clientId,
      employeeId,
      kind: "social_insurance_acquisition",
      status: "drafted",
      eventDate: employeeRecord.hiredOn,
      createdAt: timestamp,
    });
    await ports.repository.createDeadline({ id: ports.createId(), procedureCaseId, dueOn: deadlineOn });
    await ports.repository.createDraft({ id: draftId, procedureCaseId, payload: JSON.stringify(employee) });
  }
  return { outcome: "created", procedureCaseId, deadlineOn, premiumBreakdown, draftId, missingFields: [] };
}
