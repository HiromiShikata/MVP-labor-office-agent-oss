import { useState } from "react";
import { fetchJson } from "../../../../api/api-client";

export type PortalConsentNotice = { purpose: string; answerReview: string; processing: string; retention: string; consent: string; noticeVersion: string };

export const isConsentRequired = (error: unknown) => error instanceof Error && error.message === "Request failed: 403";

export function usePortalConsent() {
  const [notice, setNotice] = useState<PortalConsentNotice | null>(null);
  const requestConsent = async () => setNotice(await fetchJson<PortalConsentNotice>("/api/notice"));
  const recordConsent = async (clientId: string) => {
    if (!notice) return;
    await fetchJson("/api/consents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId, noticeVersion: notice.noticeVersion, consentedBy: clientId }),
    });
  };
  return { notice, requestConsent, recordConsent };
}
