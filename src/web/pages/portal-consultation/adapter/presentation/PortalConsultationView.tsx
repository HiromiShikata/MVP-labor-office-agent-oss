import { Badge } from "../../../../components/ui/badge";
import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Pagination, SearchBox, StateMessage } from "../../../shared";
import { clientReviewNotice } from "../../domain/client-consultation-notice";
import type { PortalConsultationRecord } from "../../domain/types";
export function PortalConsultationView({
  records,
  query,
  onQueryChange,
  offset,
  total,
  onOffsetChange,
  onReviewRequest,
}: {
  records: PortalConsultationRecord[];
  query: string;
  onQueryChange: (value: string) => void;
  offset: number;
  total: number;
  onOffsetChange: (value: number) => void;
  onReviewRequest: (id: string) => void;
}) {
  return (
    <>
      <SearchBox value={query} onChange={onQueryChange} />
      {records.length === 0 ? (
        <StateMessage state="empty-state">相談はありません</StateMessage>
      ) : (
        <div className="space-y-4">
          {records.map((record) => (
            <Card data-testid="row" key={record.id}>
              <h2 className="font-semibold">
                <a className="underline" href={`/portal/consultations/${encodeURIComponent(record.id)}`}>
                  {record.subject}
                </a>
              </h2>
              <p className="mt-2">{record.question}</p>
              <Badge className={record.status === "auto_answered" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800"}>
                {record.label ??
                  (record.status === "replied"
                    ? "回答済み"
                    : record.status === "auto_answered"
                      ? "AI が自動回答済み"
                      : record.status === "review_requested"
                        ? "社労士の確認待ち"
                        : "確認待ち")}
              </Badge>
              {record.status === "needs_review" || record.status === "review_requested" ? <p className="mt-2">{clientReviewNotice(record.reasons)}</p> : null}
              {record.answer ? (
                <>
                  <p className="mt-3 whitespace-pre-wrap">{record.answer.body}</p>
                  {record.answer.citations?.map((citation) => (
                    <a className="mt-2 block text-blue-700 underline" href={citation.sourceUrl} key={`${citation.title}-${citation.locator}`}>
                      <span>{citation.title}</span> {citation.locator}
                    </a>
                  ))}
                </>
              ) : null}
              {record.status === "auto_answered" ? (
                <Button className="mt-3" onClick={() => onReviewRequest(record.id)}>
                  社労士に確認を依頼
                </Button>
              ) : null}
            </Card>
          ))}
        </div>
      )}
      {records.length > 0 ? <Pagination offset={offset} limit={50} total={total} onChange={onOffsetChange} /> : null}
    </>
  );
}
export function PortalConsultationForm({
  onSubmit,
  onConsentError,
  notice,
  disabled = false,
}: {
  onSubmit: (subject: string, body: string, consented: boolean) => void;
  onConsentError: () => void;
  notice: { purpose: string; retention: string; scope: string; noticeVersion: string } | null;
  disabled?: boolean;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const formData = new FormData(form);
        onSubmit(formData.get("subject")?.toString() ?? "", formData.get("body")?.toString() ?? "", formData.get("consent") === "on");
      }}
    >
      <Card className="mb-6">
        <h2 className="mb-4 font-semibold">相談を送る</h2>
        <label className="block" htmlFor="consultation-subject">
          件名
          <Input id="consultation-subject" aria-label="件名" className="mt-2 block w-full" name="subject" />
        </label>
        <label className="mt-4 block" htmlFor="consultation-body">
          質問
          <textarea id="consultation-body" aria-label="質問" className="mt-2 block min-h-24 w-full rounded border border-slate-300 px-3 py-2" name="body" />
        </label>
        {notice ? (
          <div className="mt-4 rounded border border-slate-300 bg-slate-50 p-3 text-sm">
            <p>{notice.scope}</p>
            <p className="mt-1">{notice.purpose}</p>
            <p className="mt-1">{notice.retention}</p>
          </div>
        ) : null}
        <label className="mt-4 block">
          <input name="consent" type="checkbox" required aria-label="利用目的への同意" onInvalid={onConsentError} /> 利用目的と保存期間に同意する
        </label>
        <Button className="mt-4" type="submit" disabled={disabled || !notice}>
          送信
        </Button>
      </Card>
    </form>
  );
}
