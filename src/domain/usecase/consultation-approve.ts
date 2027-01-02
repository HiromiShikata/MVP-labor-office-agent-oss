import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
export type ConsultationApproveResult = { outcome: "approved"; consultationId: string } | { outcome: "not_found" } | { outcome: "forbidden" };
export async function consultationApprove(
  input: { consultationId: string; clientId: string; timestamp: string; approvedBy: string },
  ports: { repository: ConsultationRepository },
): Promise<ConsultationApproveResult> {
  const consultation = await ports.repository.find(input.consultationId);
  if (!consultation) return { outcome: "not_found" };
  if (consultation.clientId !== input.clientId) return { outcome: "forbidden" };
  await ports.repository.approve(input.consultationId, input.timestamp, input.approvedBy);
  return { outcome: "approved", consultationId: input.consultationId };
}
