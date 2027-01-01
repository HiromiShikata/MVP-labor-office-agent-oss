import { useEffect, useState } from "react";
import { fetchJson } from "../../api/api-client";
import { PageTitle, StateMessage } from "../shared";
import { PortalConsultationForm, PortalConsultationView } from "./adapter/presentation/PortalConsultationView";
import { usePortalConsultations } from "./adapter/repository/usePortalConsultations";
export function PortalConsultationPage() {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    purpose: string;
    answerReview: string;
    processing: string;
    retention: string;
    consent: string;
    noticeVersion: string;
  } | null>(null);
  const [noticeError, setNoticeError] = useState(false);
  useEffect(() => {
    globalThis
      .fetch("/api/notice")
      .then(async (response) => {
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        return (await response.json()) as {
          purpose: string;
          answerReview: string;
          processing: string;
          retention: string;
          consent: string;
          noticeVersion: string;
        };
      })
      .then(setNotice)
      .catch(() => setNoticeError(true));
  }, []);
  const result = usePortalConsultations(query, offset, refresh);
  const submit = async (subject: string, body: string, consented: boolean) => {
    if (!notice) return;
    if (!consented) {
      setSubmissionError("利用目的を確認してから送信してください");
      return;
    }
    try {
      const clientId = result.clientId;
      if (!clientId) throw new Error("Client identity is unavailable");
      const consentResponse = await fetchJson<{ noticeVersion?: string }>(`/api/consents?clientId=${encodeURIComponent(clientId)}`).catch(() => null);
      if (consentResponse?.noticeVersion !== notice.noticeVersion)
        await fetchJson("/api/consents", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ clientId, noticeVersion: notice.noticeVersion, consentedBy: clientId }),
        });
      await fetchJson<{ status?: string; label?: string }>("/api/consultations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId, subject, body }),
      });
      setSubmissionError(null);
      setRefresh((value) => value + 1);
    } catch {
      setSubmissionError("相談を送信できません");
    }
  };
  const review = async (id: string) => {
    try {
      const clientId = result.clientId;
      if (!clientId) throw new Error("Client identity is unavailable");
      await fetchJson(`/api/consultations/${encodeURIComponent(id)}/review-request?clientId=${encodeURIComponent(clientId)}`, { method: "POST" });
      setRefresh((value) => value + 1);
    } catch {
      setSubmissionError("確認を依頼できません");
    }
  };
  return (
    <>
      <PageTitle>相談</PageTitle>
      {noticeError ? (
        <div data-testid="notice-error-state">
          <StateMessage state="error-state">利用目的を読み込めません</StateMessage>
        </div>
      ) : null}
      <PortalConsultationForm
        key={refresh}
        notice={notice}
        disabled={noticeError}
        onSubmit={submit}
        onConsentError={() => setSubmissionError("利用目的を確認してから送信してください")}
      />
      {submissionError ? <StateMessage state="error-state">{submissionError}</StateMessage> : null}
      {result.loading ? (
        <StateMessage state="loading-state">読み込み中</StateMessage>
      ) : result.error ? (
        <StateMessage state="error-state">相談を読み込めません</StateMessage>
      ) : (
        <PortalConsultationView
          records={result.data?.consultations ?? []}
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            setOffset(0);
          }}
          offset={offset}
          total={result.data?.total ?? 0}
          onOffsetChange={setOffset}
          onReviewRequest={review}
        />
      )}
    </>
  );
}
