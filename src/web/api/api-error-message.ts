import { ApiError } from "./api-client";

const messages: Readonly<Record<string, string>> = {
  forbidden: "この操作は許可されていません",
  tenant_required: "この操作は許可されていません",
  scope_not_granted: "自分が持たない操作や範囲は指定できません",
  client_not_granted: "自分が担当しない顧問先は指定できません",
  organization_not_assigned: "自分が管理できない組織は指定できません",
  role_name_taken: "同じ名前のロールがあります",
  reserved_role_name: "SuperAdmin と Owner はロール名に使えません",
  invalid_role_name: "ロール名は 64 文字以内で入力してください",
  invalid_operation: "操作の指定が正しくありません",
  invalid_visibility: "範囲の指定が正しくありません",
  role_not_found: "ロールが見つかりません",
  user_not_found: "利用者が見つかりません",
  email_taken: "このメールアドレスは登録済みです",
  invalid_email: "メールアドレスの形式が正しくありません",
  organization_not_found: "組織が見つかりません",
  client_not_found: "顧問先が見つかりません",
  client_already_organized: "この顧問先は組織に登録済みです",
  invalid_organization_name: "組織名を入力してください",
  invalid_user_name: "氏名を入力してください",
  invalid_tenant_name: "事務所名を入力してください",
  invalid_owner_email: "Owner のメールアドレスが正しくありません",
  owner_email_taken: "このメールアドレスは登録済みです",
  invalid_owner_name: "Owner の氏名は 64 文字以内で入力してください",
  owner_is_client_contact: "顧問先の担当者は Owner にできません",
  tenant_not_found: "テナントが見つかりません",
  client_organization_not_renamable: "顧問先の組織名は顧問先の名前です",
};

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  return (error.code === null ? undefined : messages[error.code]) ?? (error.status === 403 ? "この操作は許可されていません" : fallback);
}
