import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";

export type ConsultationAnswerEditResult =
  { outcome: "updated"; consultationId: string; body: string } | { outcome: "invalid_body" | "not_found" | "already_replied" };

export async function consultationAnswerEdit(
  input: { consultationId: string; body: string; createdAt: string; markHumanEdit?: boolean },
  ports: { repository: ConsultationRepository; createId?: () => string },
): Promise<ConsultationAnswerEditResult> {
  if (!input.body.trim() || input.body.length > 5000) return { outcome: "invalid_body" };
  const consultation = await ports.repository.find(input.consultationId);
  if (!consultation) return { outcome: "not_found" };
  if (consultation.status === "replied") return { outcome: "already_replied" };
  if (!ports.repository.updateAnswerBody) return { outcome: "not_found" };
  const updated =
    input.markHumanEdit === undefined
      ? await ports.repository.updateAnswerBody(input.consultationId, input.body)
      : await ports.repository.updateAnswerBody(input.consultationId, input.body, input.markHumanEdit);
  if (!updated) return { outcome: "already_replied" };
  await ports.repository.createAgentRun({
    id: ports.createId?.() ?? crypto.randomUUID(),
    consultationId: input.consultationId,
    evidenceIds: [],
    confidence: null,
    decision: "human_edit",
    model: "office",
    task: "human_edit",
    createdAt: input.createdAt,
  });
  return { outcome: "updated", consultationId: input.consultationId, body: input.body };
}
