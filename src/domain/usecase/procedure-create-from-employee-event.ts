import { CURRENT_NOTICE_VERSION } from "../consent/notice-version";
import { calculateEmployeePremium, UnsupportedPrefectureError } from "../premium/calculate-employee-premium";
import { calculateSocialInsuranceAcquisitionDeadline } from "../procedure/acquisition-deadline";
import { ageAtDate } from "../procedure/age-at-date";
import { isCalendarDate } from "../procedure/is-calendar-date";
import { listMissingRequiredFields } from "../procedure/missing-required-fields";
import { calculateSocialInsuranceLossDate, calculateSocialInsuranceLossDeadline } from "../procedure/social-insurance-loss-deadline";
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
  | { outcome: "unsupported_prefecture"; missingFields: string[]; prefecture: string }
  | { outcome: "collecting_info"; procedureCaseId: string; missingFields: string[]; questions: Array<{ fieldKey: string; label: string; text: string }> }
  | { outcome: "missing_required_fields"; missingFields: string[] }
  | { outcome: "consent_required" | "invalid_procedure_case" | "invalid_leave_date" }
  | { outcome: "employee_not_found" | "employee_already_left" };
export type EmployeeEventInput = {
  clientId: string;
  kind: "join" | "leave";
  leaveDate?: string;
  employeeId?: string;
  procedureCaseId?: string;
  employee: Record<string, unknown>;
};
type ProcedureRequesterRole = "office" | "client";
export async function procedureCreateFromEmployeeEvent(
  input: EmployeeEventInput,
  ports: {
    repository: ProcedureRepository;
    consent: ConsentRepository;
    createId: () => string;
    timestamp: () => string;
    noticeVersion?: string;
    requesterRole?: ProcedureRequesterRole;
  },
): Promise<ProcedureCreateFromEmployeeEventResult> {
  const consent = await ports.consent.findLatest(input.clientId);
  if (!consent || consent.noticeVersion !== CURRENT_NOTICE_VERSION) return { outcome: "consent_required" };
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
  const registeredEmployeeId = input.kind === "leave" ? (input.employeeId ?? null) : null;
  const employeeId = existing?.employeeId ?? registeredEmployeeId ?? ports.createId();
  const procedureCaseId = existing?.id ?? ports.createId();
  const timestamp = ports.timestamp();
  const employee = input.employee;
  const hiredOn = typeof employee.hiredOn === "string" ? employee.hiredOn : null;
  const isPortalRegistration = ports.requesterRole === "client";
  const prefecture =
    typeof employee.prefecture === "string"
      ? employee.prefecture
      : isPortalRegistration
        ? ((await ports.repository.findClientPrefecture?.(input.clientId)) ?? null)
        : null;
  const calculatedAgeYears = isPortalRegistration && typeof employee.birthDate === "string" && hiredOn ? ageAtDate(employee.birthDate, hiredOn) : null;
  const ageYears = typeof employee.ageYears === "number" ? employee.ageYears : calculatedAgeYears;
  const procedureEmployee = {
    ...employee,
    ...(prefecture ? { prefecture } : {}),
    ...(ageYears !== null ? { ageYears } : {}),
  };
  const employeeRecord = {
    id: employeeId,
    clientId: input.clientId,
    displayName: typeof employee.displayName === "string" ? employee.displayName : "",
    hiredOn: typeof employee.hiredOn === "string" ? employee.hiredOn : null,
    leftOn: input.kind === "leave" && typeof input.leaveDate === "string" ? input.leaveDate : null,
    employmentType: typeof employee.employmentType === "string" ? employee.employmentType : null,
    monthlyPayYen: typeof employee.monthlyPayYen === "number" ? employee.monthlyPayYen : null,
    socialInsurance: typeof employee.applicableInsurance === "string" && employee.applicableInsurance.includes("健康") ? 1 : 0,
    employmentInsurance: typeof employee.applicableInsurance === "string" && employee.applicableInsurance.includes("雇用") ? 1 : 0,
  };
  const createEmployee = async () => ports.repository.createEmployee(employeeRecord);
  if (input.kind === "leave") {
    let lossDate: string;
    let leaveDeadlineOn: string;
    try {
      lossDate = calculateSocialInsuranceLossDate(input.leaveDate ?? "");
      leaveDeadlineOn = calculateSocialInsuranceLossDeadline(input.leaveDate ?? "");
    } catch {
      return { outcome: "invalid_leave_date" };
    }
    const leaveMissingFields = [
      ...(typeof employee.displayName === "string" && employee.displayName.trim() !== "" ? [] : ["displayName"]),
      ...(typeof employee.applicableInsurance === "string" && employee.applicableInsurance.trim() !== "" ? [] : ["applicableInsurance"]),
    ];
    const leaveDraftId = ports.createId();
    if (registeredEmployeeId === null) await createEmployee();
    else {
      const registered = await ports.repository.findEmployee(registeredEmployeeId);
      if (!registered || registered.clientId !== input.clientId) return { outcome: "employee_not_found" };
      if (registered.leftOn !== null) return { outcome: "employee_already_left" };
      await ports.repository.markEmployeeLeft(registeredEmployeeId, input.leaveDate as string);
    }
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
      payload: JSON.stringify(procedureEmployee),
      createdAt: timestamp,
    });
    await ports.repository.createDeadline({ id: ports.createId(), procedureCaseId, dueOn: leaveDeadlineOn });
    await ports.repository.createDraft({
      id: leaveDraftId,
      procedureCaseId,
      payload: JSON.stringify({
        displayName: typeof employee.displayName === "string" ? employee.displayName : null,
        applicableInsurance: typeof employee.applicableInsurance === "string" ? employee.applicableInsurance : null,
        leaveDate: input.leaveDate,
        lossDate,
      }),
      schemaVersion: "shaho-loss-v1",
      validationJson: JSON.stringify({ errors: leaveMissingFields }),
    });
    return { outcome: "created", procedureCaseId, deadlineOn: leaveDeadlineOn, draftId: leaveDraftId, missingFields: leaveMissingFields };
  }
  const missingFields = listMissingRequiredFields({
    name: typeof employee.displayName === "string" ? employee.displayName : null,
    address: typeof employee.address === "string" ? employee.address : null,
    employmentType: typeof employee.employmentType === "string" ? employee.employmentType : null,
    hiredOn: typeof employee.hiredOn === "string" ? employee.hiredOn : null,
    monthlyPayYen: typeof employee.monthlyPayYen === "number" ? employee.monthlyPayYen : null,
    applicableInsurance: typeof employee.applicableInsurance === "string" ? employee.applicableInsurance : null,
    prefecture: typeof procedureEmployee.prefecture === "string" ? procedureEmployee.prefecture : null,
    ageYears: typeof procedureEmployee.ageYears === "number" ? procedureEmployee.ageYears : null,
  });
  const hiredOnDeadlineOn = hiredOn !== null && isCalendarDate(hiredOn) ? calculateSocialInsuranceAcquisitionDeadline(hiredOn) : null;
  const questionFields = isPortalRegistration
    ? [
        ...missingFields.filter(
          (fieldKey) =>
            fieldKey !== "applicableInsurance" && fieldKey !== "ageYears" && (fieldKey !== "prefecture" || procedureEmployee.prefecture === undefined),
        ),
        ...(procedureEmployee.ageYears === undefined ? ["birthDate"] : []),
      ]
    : missingFields;
  if (questionFields.length) {
    if (existing) {
      if (!(await ports.repository.resumeEmployeeEvent({ procedureCaseId, employee: employeeRecord }))) return { outcome: "invalid_procedure_case" };
      if (hiredOnDeadlineOn !== null && !(await ports.repository.findDeadline(procedureCaseId)))
        await ports.repository.createDeadline({ id: ports.createId(), procedureCaseId, dueOn: hiredOnDeadlineOn });
    } else {
      await createEmployee();
      await ports.repository.createEmployeeEvent({
        id: ports.createId(),
        clientId: input.clientId,
        employeeId,
        kind: input.kind,
        payload: JSON.stringify(procedureEmployee),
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
      if (hiredOnDeadlineOn !== null) await ports.repository.createDeadline({ id: ports.createId(), procedureCaseId, dueOn: hiredOnDeadlineOn });
    }
    const labels: Record<string, string> = {
      name: "氏名",
      birthDate: "生年月日",
      address: "住所",
      employmentType: "雇用形態",
      hiredOn: "入社日",
      monthlyPayYen: "月額報酬",
      applicableInsurance: "加入保険",
      prefecture: "都道府県",
      ageYears: "年齢",
    };
    const questions = questionFields.map((fieldKey) => ({ fieldKey, label: labels[fieldKey], text: `${labels[fieldKey]}を入力してください。` }));
    for (const question of questions)
      await ports.repository.createQuestion?.({
        id: ports.createId(),
        procedureCaseId,
        fieldKey: question.fieldKey,
        question: question.text,
        answer: null,
        createdAt: timestamp,
      });
    return { outcome: "collecting_info", procedureCaseId, missingFields: questionFields, questions };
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
      prefecture: procedureEmployee.prefecture as string,
      ageYears: procedureEmployee.ageYears as number,
      fiscalYearMonth: (employee.hiredOn as string).slice(0, 7),
    });
  } catch (error) {
    if (error instanceof UnsupportedPrefectureError) return { outcome: "unsupported_prefecture", missingFields: [], prefecture: error.prefecture };
    return { outcome: "unsupported_monthly_remuneration", missingFields: [] };
  }
  const draftId = ports.createId();
  if (existing) {
    const updated = await ports.repository.resumeEmployeeEvent({
      procedureCaseId,
      employee: employeeRecord,
      draft: { id: draftId, payload: JSON.stringify(procedureEmployee), deadlineId: ports.createId(), deadlineOn },
    });
    if (!updated) return { outcome: "invalid_procedure_case" };
  } else {
    await createEmployee();
    await ports.repository.createEmployeeEvent({
      id: ports.createId(),
      clientId: input.clientId,
      employeeId,
      kind: input.kind,
      payload: JSON.stringify(procedureEmployee),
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
    await ports.repository.createDraft({ id: draftId, procedureCaseId, payload: JSON.stringify(procedureEmployee) });
  }
  return { outcome: "created", procedureCaseId, deadlineOn, premiumBreakdown, draftId, missingFields: [] };
}
