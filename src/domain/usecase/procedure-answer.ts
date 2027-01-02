import { prefectureHealthRateTenThousandths } from "../premium/prefecture-health-rate";
import { calculateSocialInsuranceAcquisitionDeadline } from "../procedure/acquisition-deadline";
import { ageAtDate } from "../procedure/age-at-date";
import { isCalendarDate } from "../procedure/is-calendar-date";
import { isProcedureInformationAnswer, listProcedureInformation } from "../procedure/procedure-information";
import type { ProcedureRepository } from "./adapter-interface/repository/procedure-repository";
import { procedureValuesFind } from "./procedure-information-find";

export type ProcedureAnswerResult =
  { outcome: "answered"; procedure: NonNullable<Awaited<ReturnType<ProcedureRepository["find"]>>> } | { outcome: "not_found" } | { outcome: "invalid_answers" };

export async function procedureAnswer(
  input: { procedureId: string; answers: Record<string, string> },
  ports: { repository: ProcedureRepository; createId: () => string },
): Promise<ProcedureAnswerResult> {
  if (Object.entries(input.answers).some(([fieldKey, answer]) => !isProcedureInformationAnswer(fieldKey, answer))) return { outcome: "invalid_answers" };
  const procedure = await ports.repository.find(input.procedureId);
  if (!procedure) return { outcome: "not_found" };
  if (procedure.status !== "collecting_info") return { outcome: "answered", procedure };
  const draft = await ports.repository.findDraft(input.procedureId);
  const values = {
    ...(await procedureValuesFind(procedure, ports)),
    ...Object.fromEntries(Object.entries(input.answers).filter(([, answer]) => answer !== "")),
  } as Record<string, unknown>;
  if (values.ageYears === undefined && typeof values.birthDate === "string" && typeof values.hiredOn === "string") {
    const calculatedAgeYears = ageAtDate(values.birthDate, values.hiredOn);
    if (calculatedAgeYears !== null) values.ageYears = calculatedAgeYears;
    else delete values.birthDate;
  }
  const items = listProcedureInformation(procedure.kind, values);
  const complete =
    items.length > 0 &&
    items.every((item) => item.value !== null) &&
    (procedure.kind !== "social_insurance_acquisition" ||
      (typeof values.ageYears === "number" && typeof values.prefecture === "string" && Object.hasOwn(prefectureHealthRateTenThousandths, values.prefecture)));
  if (!draft) {
    await ports.repository.createDraft({
      id: ports.createId(),
      procedureCaseId: input.procedureId,
      payload: JSON.stringify(values),
      status: complete ? "drafted" : "collecting_info",
    });
  }
  await ports.repository.answer(input.procedureId, values, input.answers, complete ? "drafted" : "collecting_info");
  if (
    procedure.kind === "social_insurance_acquisition" &&
    typeof values.hiredOn === "string" &&
    isCalendarDate(values.hiredOn) &&
    !(await ports.repository.findDeadline(input.procedureId))
  )
    await ports.repository.createDeadline({
      id: ports.createId(),
      procedureCaseId: input.procedureId,
      dueOn: calculateSocialInsuranceAcquisitionDeadline(values.hiredOn),
    });
  if (!complete) return { outcome: "answered", procedure };
  await ports.repository.updateStatus(input.procedureId, "drafted");
  return { outcome: "answered", procedure: { ...procedure, status: "drafted" } };
}
