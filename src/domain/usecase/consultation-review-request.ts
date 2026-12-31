import type { ConsentRepository } from "./adapter-interface/repository/consent-repository";
import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";

export type ConsultationReviewRequestResult =
  { outcome: "requested"; consultationId: string } | { outcome: "not_found" } | { outcome: "forbidden" } | { outcome: "consent_required" };

export async function consultationReviewRequest(
  input: { consultationId: string; clientId: string; timestamp: string },
  ports: { repository: ConsultationRepository; consent: ConsentRepository; noticeVersion: string },
): Promise<ConsultationReviewRequestResult> {
  const consultation = await ports.repository.find(input.consultationId);
  if (!consultation) return { outcome: "not_found" };
  if (consultation.clientId !== input.clientId) return { outcome: "forbidden" };
  const consent = await ports.consent.findLatest(input.clientId);
  if (!consent || consent.noticeVersion !== ports.noticeVersion) return { outcome: "consent_required" };
  if (consultation.status !== "review_requested") await ports.repository.requestReview(input.consultationId, input.timestamp);
  return { outcome: "requested", consultationId: input.consultationId };
}
