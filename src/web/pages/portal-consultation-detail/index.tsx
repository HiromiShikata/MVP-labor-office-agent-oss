import { useState } from "react";
import { fetchJson } from "../../api/api-client";
import { PortalConsentFieldView } from "../portal-consent/adapter/presentation/PortalConsentFieldView";
import { isConsentRequired, usePortalConsent } from "../portal-consent/adapter/repository/usePortalConsent";
import { StateMessage } from "../shared";
import { PortalConsultationDetailView } from "./adapter/presentation/PortalConsultationDetailView";
import { usePortalConsultationDetail } from "./adapter/repository/usePortalConsultationDetail";

const followUpSuffix = "（追加の質問）";

export function PortalConsultationDetailPage() {
  const id = decodeURIComponent(window.location.pathname.split("/").pop() ?? "");
  const { data, error } = usePortalConsultationDetail(id);
  const { notice, requestConsent, recordConsent } = usePortalConsent();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  if (error) return <StateMessage state="error-state">相談を読み込めません</StateMessage>;
  if (!data) return <StateMessage state="loading-state">読み込み中</StateMessage>;
  const followUp = async (question: string, consented: boolean) => {
    if (question.trim() === "") return setErrorMessage("質問を入力してください");
    if (notice && !consented) return setErrorMessage("利用目的を確認してから送信してください");
    const subject = data.subject.endsWith(followUpSuffix) ? data.subject : `${data.subject}${followUpSuffix}`;
    try {
      if (notice) await recordConsent(data.clientId);
      const created = await fetchJson<{ consultationId: string }>("/api/consultations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: data.clientId, subject, body: question }),
      });
      window.location.assign(`/portal/consultations/${encodeURIComponent(created.consultationId)}`);
    } catch (submissionError) {
      if (!isConsentRequired(submissionError)) return setErrorMessage("質問を送信できません");
      await requestConsent();
      setErrorMessage("利用目的を確認してから送信してください");
    }
  };
  return (
    <PortalConsultationDetailView
      consultation={data}
      onFollowUp={followUp}
      consentField={<PortalConsentFieldView notice={notice} />}
      errorMessage={errorMessage}
    />
  );
}
