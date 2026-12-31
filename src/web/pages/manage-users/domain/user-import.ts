const USER_IMPORT_ERROR_LABELS = new Map<string, string>([
  ["column_count_mismatch", "項目数が見出しと合いません"],
  ["name_required", "氏名がありません"],
  ["name_too_long", "氏名が長すぎます"],
  ["invalid_email", "メールアドレスの形式が正しくありません"],
  ["duplicate_email_in_file", "同じメールアドレスがファイル内にあります"],
  ["email_taken", "このメールアドレスは登録済みです"],
  ["role_not_found", "ロールが見つかりません"],
  ["organization_not_found", "所属組織が見つかりません"],
  ["role_scope_not_granted", "自分が持たない操作や範囲を含むロールです"],
]);

export function userImportErrorLabel(code: string): string {
  const label = USER_IMPORT_ERROR_LABELS.get(code);
  if (label === undefined) throw new Error(`Unknown user import error code: ${code}`);
  return label;
}
