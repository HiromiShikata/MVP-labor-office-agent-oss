import type { PortalStatusTone } from "./adapter/presentation/PortalStatusBadgeView";

export type PortalStatus = { tone: PortalStatusTone; label: string };

export const portalConsultationStatus = (status: string): PortalStatus => {
  if (status === "auto_answered") return { tone: "info", label: "AI が自動回答済み" };
  if (status === "replied") return { tone: "success", label: "回答済み" };
  return { tone: "warning", label: "社労士の確認待ち" };
};

const procedureStatuses: Record<string, PortalStatus> = {
  collecting_info: { tone: "warning", label: "情報待ち" },
  drafted: { tone: "info", label: "AI が作成済み" },
  submission_waiting: { tone: "success", label: "承認済み・送信待ち" },
};

export const portalProcedureStatus = (status: string): PortalStatus => procedureStatuses[status] ?? { tone: "warning", label: status };

const procedureKindLabels: Record<string, string> = {
  social_insurance_acquisition: "健康保険・厚生年金 資格取得届",
  social_insurance_loss: "健康保険・厚生年金 資格喪失届",
  employment_insurance_acquisition: "雇用保険 資格取得届",
};

export const portalProcedureKindLabel = (kind: string) => procedureKindLabels[kind] ?? kind;

export const portalProcedureDetailKindLabel = (kind: string) => (kind === "social_insurance_acquisition" ? "資格取得届" : portalProcedureKindLabel(kind));
