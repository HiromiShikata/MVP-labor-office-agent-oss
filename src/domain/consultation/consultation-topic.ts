export const consultationTopics = ["労働時間", "賃金", "解雇", "休暇", "社会保険", "雇用契約", "採用", "ハラスメント", "その他"] as const;
export type ConsultationTopic = (typeof consultationTopics)[number];

export function normalizeConsultationTopic(value: unknown): ConsultationTopic {
  return typeof value === "string" && consultationTopics.includes(value as ConsultationTopic) ? (value as ConsultationTopic) : "その他";
}
