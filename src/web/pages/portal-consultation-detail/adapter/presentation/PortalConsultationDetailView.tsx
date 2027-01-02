import type { ReactNode } from "react";
import { UNWRITTEN_ANSWER_BODY } from "../../../../../domain/consultation/unwritten-answer-body";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Textarea } from "../../../../components/ui/textarea";
import { clientReviewNotice } from "../../../portal-consultation/domain/client-consultation-notice";
import { PortalDetailHeaderView } from "../../../portal-detail-header/adapter/presentation/PortalDetailHeaderView";
import { PortalStatusBadgeView } from "../../../portal-status/adapter/presentation/PortalStatusBadgeView";
import { portalConsultationStatus } from "../../../portal-status/portal-status-labels";
import type { PortalConsultationDetail } from "../../domain/types";

const cardClassName = "rounded-xl! border-0! shadow-none! ring-1 ring-slate-200";

const numberedLines = (body: string) => {
  const occurrences = new Map<string, number>();
  return body
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const occurrence = (occurrences.get(line) ?? 0) + 1;
      occurrences.set(line, occurrence);
      return { key: `${line}-${occurrence}`, line };
    });
};

export function PortalConsultationDetailView({
  consultation,
  onFollowUp,
  consentField,
  errorMessage,
}: {
  consultation: PortalConsultationDetail;
  onFollowUp: (question: string, consented: boolean) => void;
  consentField: ReactNode;
  errorMessage: string | null;
}) {
  const status = portalConsultationStatus(consultation.status);
  const answer = typeof consultation.answer === "string" ? { body: consultation.answer } : consultation.answer;
  const citations = typeof consultation.answer === "string" ? [] : (consultation.answer?.citations ?? []);
  return (
    <div className="leading-5 [&>header>div]:min-h-[21px]">
      <PortalDetailHeaderView
        collectionLabel="相談"
        collectionPath="/portal/consultations"
        title={consultation.subject}
        badge={<PortalStatusBadgeView tone={status.tone} label={status.label} />}
      />
      {(consultation.status === "needs_review" || consultation.status === "review_requested") && consultation.reasons?.length ? (
        <p className="mb-6">{clientReviewNotice(consultation.reasons)}</p>
      ) : null}
      <Card className={`mb-6 ${cardClassName}`}>
        <h2 className="mb-4 text-base font-semibold">質問</h2>
        <p className="whitespace-pre-wrap">{consultation.question}</p>
      </Card>
      {answer && answer.body !== UNWRITTEN_ANSWER_BODY ? (
        <Card className={`mb-6 ${cardClassName}`}>
          <h2 className="mb-4 text-base font-semibold">回答</h2>
          <div className="space-y-4">
            {numberedLines(answer.body).map(({ key, line }) => (
              <p key={key}>{line}</p>
            ))}
          </div>
        </Card>
      ) : null}
      {citations.length > 0 ? (
        <section className="mb-6">
          <h2 className="mb-6 text-xl font-semibold">根拠</h2>
          <div className="space-y-4">
            {citations.map((citation, index) => (
              <Card className={cardClassName} key={`${citation.title}-${citation.locator}`}>
                <h3 className="mb-4 text-base font-semibold">
                  [{index + 1}] {citation.title} {citation.locator}
                </h3>
                {citation.excerpt ? <p className="mb-4 leading-relaxed">{citation.excerpt}</p> : null}
                <a className="break-all text-[var(--color-primary)] underline" href={citation.sourceUrl}>
                  {citation.sourceUrl}
                </a>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          onFollowUp(formData.get("question")?.toString() ?? "", formData.get("consent") === "on");
        }}
      >
        <label className="block leading-5" htmlFor="additional-question">
          追加の質問
        </label>
        <Textarea id="additional-question" name="question" className="block h-16 w-full" />
        {consentField}
        {errorMessage ? (
          <p className="mt-2 text-red-700" role="alert">
            {errorMessage}
          </p>
        ) : null}
        <Button className="mt-2 h-8 border border-slate-300 px-2.5! py-0! text-sm font-semibold" type="submit">
          送信
        </Button>
      </form>
    </div>
  );
}
