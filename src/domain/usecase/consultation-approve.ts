import { UNWRITTEN_ANSWER_BODY } from "../consultation/unwritten-answer-body";
import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
export type ConsultationApproveResult =
  { outcome: "approved"; consultationId: string } | { outcome: "not_found" } | { outcome: "forbidden" } | { outcome: "answer_not_written" };
export async function consultationApprove(
  input: { consultationId: string; clientId: string; timestamp: string; approvedBy: string; requireWrittenAnswer?: boolean },
  ports: { repository: ConsultationRepository },
): Promise<ConsultationApproveResult> {
  const consultation = await ports.repository.find(input.consultationId);
  if (!consultation) return { outcome: "not_found" };
  if (consultation.clientId !== input.clientId) return { outcome: "forbidden" };
  if (input.requireWrittenAnswer !== false) {
    const answer = await ports.repository.findAnswer(input.consultationId);
    if (answer?.body === UNWRITTEN_ANSWER_BODY) return { outcome: "answer_not_written" };
  }
  await ports.repository.approve(input.consultationId, input.timestamp, input.approvedBy);
  return { outcome: "approved", consultationId: input.consultationId };
}
