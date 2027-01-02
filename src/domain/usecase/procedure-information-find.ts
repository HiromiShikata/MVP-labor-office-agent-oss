import { ageAtDate } from "../procedure/age-at-date";
import { listProcedureInformation, type ProcedureInformationItem } from "../procedure/procedure-information";
import type { ProcedureRecord, ProcedureRepository } from "./adapter-interface/repository/procedure-repository";

const parsePayload = (payload: string | null): Record<string, unknown> => (payload ? (JSON.parse(payload) as Record<string, unknown>) : {});

export async function procedureValuesFind(procedure: ProcedureRecord, ports: { repository: ProcedureRepository }): Promise<Record<string, unknown>> {
  const [employee, eventPayload, draft, clientPrefecture] = await Promise.all([
    procedure.employeeId ? ports.repository.findEmployee(procedure.employeeId) : null,
    procedure.employeeId ? ports.repository.findJoinEventPayload(procedure.employeeId) : null,
    ports.repository.findDraft(procedure.id),
    ports.repository.findClientPrefecture(procedure.clientId),
  ]);
  const eventValues = parsePayload(eventPayload);
  const draftValues = parsePayload(draft?.payloadJson ?? null);
  const hiredOn =
    typeof draftValues.hiredOn === "string" ? draftValues.hiredOn : typeof eventValues.hiredOn === "string" ? eventValues.hiredOn : procedure.eventDate;
  const birthDate =
    typeof draftValues.birthDate === "string" ? draftValues.birthDate : typeof eventValues.birthDate === "string" ? eventValues.birthDate : null;
  const eventValuesForProcedure = { ...eventValues };
  if (typeof eventValues.birthDate === "string" && typeof hiredOn === "string" && ageAtDate(eventValues.birthDate, hiredOn) === null)
    delete eventValuesForProcedure.birthDate;
  const ageYears =
    typeof draftValues.ageYears === "number"
      ? draftValues.ageYears
      : typeof eventValues.ageYears === "number"
        ? eventValues.ageYears
        : birthDate && hiredOn
          ? ageAtDate(birthDate, hiredOn)
          : null;
  const employeePrefecture = employee && "prefecture" in employee && typeof employee.prefecture === "string" ? employee.prefecture : null;
  const sources = [
    employee
      ? {
          displayName: employee.displayName,
          hiredOn: employee.hiredOn,
          employmentType: employee.employmentType,
          monthlyPayYen: employee.monthlyPayYen,
        }
      : {},
    clientPrefecture ? { prefecture: clientPrefecture } : {},
    eventValuesForProcedure,
    draftValues,
    employeePrefecture ? { prefecture: employeePrefecture } : {},
    ageYears === null ? {} : { ageYears },
  ];
  const values = Object.fromEntries(
    sources.flatMap((source) => Object.entries(source).filter(([, value]) => value !== null && value !== undefined && value !== "")),
  );
  if (values.ageYears === undefined && typeof values.birthDate === "string" && typeof values.hiredOn === "string") {
    const calculatedAgeYears = ageAtDate(values.birthDate, values.hiredOn);
    if (calculatedAgeYears !== null) values.ageYears = calculatedAgeYears;
  }
  return values;
}

export async function procedureInformationFind(
  procedure: ProcedureRecord,
  ports: { repository: ProcedureRepository },
): Promise<{ employeeName: string | null; items: ProcedureInformationItem[] }> {
  const values = await procedureValuesFind(procedure, ports);
  return {
    employeeName: typeof values.displayName === "string" ? values.displayName : null,
    items: listProcedureInformation(procedure.kind, values),
  };
}
