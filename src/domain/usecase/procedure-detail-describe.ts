import type { ProposedArticle } from "../consultation/article-proposal";
import { prefectureHealthRateTenThousandths } from "../premium/prefecture-health-rate";
import { findProcedureFilingBasis } from "../procedure/procedure-filing-basis";
import { buildSocialInsuranceFiling } from "../procedure/social-insurance-filing";
import type { ConsultationEvidenceRecord } from "./adapter-interface/repository/consultation-repository";
import type { DraftRecord, ProcedureRecord, ProcedureRepository } from "./adapter-interface/repository/procedure-repository";

const readPayload = (draft: DraftRecord | null): Record<string, unknown> => {
  if (!draft) return {};
  try {
    const payload: unknown = JSON.parse(draft.payloadJson);
    return payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : {};
  } catch (error) {
    console.error("invalid procedure draft payload", draft.id, error);
    return {};
  }
};

export type ProcedureDetailDescribeResult =
  | { outcome: "unsupported_prefecture"; prefecture: string }
  | {
      clientName: string | null;
      employee: { displayName: string; ageYears: number | null; hiredOn: string | null; leaveDate: string | null } | null;
      filing: ReturnType<typeof buildSocialInsuranceFiling>;
      deadlineRule: string | null;
      basis: Array<{ title: string; locator: string; body: string; sourceUrl: string }>;
      questions: Array<{ question: string; answer: string | null }>;
    };

export async function procedureDetailDescribe(
  input: { procedure: ProcedureRecord; draft: DraftRecord | null },
  ports: {
    repository: ProcedureRepository;
    evidence: { findEvidenceByArticles(articles: ProposedArticle[]): Promise<ConsultationEvidenceRecord[]> };
  },
) {
  const payload = readPayload(input.draft);
  const basis = findProcedureFilingBasis(input.procedure.kind);
  const found = basis ? await ports.evidence.findEvidenceByArticles(basis.articles) : [];
  const ageYears = typeof payload.ageYears === "number" ? payload.ageYears : null;
  const isLoss = input.procedure.kind === "social_insurance_loss";
  const hiredOn = typeof payload.hiredOn === "string" ? payload.hiredOn : isLoss ? (input.procedure.employeeHiredOn ?? null) : input.procedure.eventDate;
  const leaveDate = isLoss ? (typeof payload.leaveDate === "string" ? payload.leaveDate : input.procedure.eventDate) : null;
  const displayName = input.procedure.employeeName ?? (typeof payload.displayName === "string" ? payload.displayName : null);
  const prefecture = typeof payload.prefecture === "string" ? payload.prefecture : "";
  if (
    input.procedure.kind === "social_insurance_acquisition" &&
    typeof payload.monthlyPayYen === "number" &&
    ageYears !== null &&
    !Object.hasOwn(prefectureHealthRateTenThousandths, prefecture)
  )
    return { outcome: "unsupported_prefecture", prefecture };
  const filing =
    input.procedure.kind === "social_insurance_acquisition" && typeof payload.monthlyPayYen === "number" && ageYears !== null
      ? buildSocialInsuranceFiling({ monthlyPayYen: payload.monthlyPayYen, prefecture, ageYears, fiscalYearMonth: (hiredOn ?? "").slice(0, 7) })
      : null;
  const questions = (await ports.repository.listQuestions?.(input.procedure.id)) ?? [];
  return {
    clientName: input.procedure.clientName ?? null,
    employee: displayName ? { displayName, ageYears, hiredOn, leaveDate } : null,
    filing,
    deadlineRule: basis?.deadlineRule ?? null,
    basis: (basis?.articles ?? []).flatMap((article) =>
      found
        .filter((evidence) => evidence.title === article.lawTitle && evidence.locator === article.locator)
        .map((evidence) => ({ title: evidence.title, locator: evidence.locator, body: evidence.body, sourceUrl: evidence.sourceUrl })),
    ),
    questions: questions.map((question) => ({ question: question.question, answer: question.answer })),
  };
}
