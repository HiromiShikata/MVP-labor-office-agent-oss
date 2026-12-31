export type ConsultationAutoAnswer = "unset" | "enabled" | "disabled";
export type TenantSettingsInput = { officeName: string; notificationEmail: string; consultationAutoAnswer: ConsultationAutoAnswer };

const OFFICE_NAME_MAX_LENGTH = 64;
const consultationAutoAnswerLabels: Record<ConsultationAutoAnswer, string> = { unset: "未設定", enabled: "有効", disabled: "無効" };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const consultationAutoAnswerLabel = (value: ConsultationAutoAnswer): string => consultationAutoAnswerLabels[value];

export function validateTenantSettingsInput(input: TenantSettingsInput): string | null {
  const officeName = input.officeName.trim();
  if (officeName === "") return "事務所名を入力してください";
  if (officeName.length > OFFICE_NAME_MAX_LENGTH) return "事務所名は64文字以内で入力してください";
  const notificationEmail = input.notificationEmail.trim();
  if (notificationEmail !== "" && !EMAIL_PATTERN.test(notificationEmail)) return "通知先メールアドレスの形式が正しくありません";
  return null;
}
