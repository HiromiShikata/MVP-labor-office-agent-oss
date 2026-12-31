const ORGANIZATION_IMPORT_ERROR_LABELS = new Map<string, string>([
  ["column_count_mismatch", "項目数が見出しと合いません"],
  ["name_required", "名前がありません"],
  ["name_too_long", "名前が長すぎます"],
  ["duplicate_department_name", "同じ名前の所属組織があります"],
  ["client_not_found", "顧問先が見つかりません"],
  ["client_ambiguous", "同じ名前の顧問先が複数あります"],
  ["client_already_organized", "この顧問先はすでに組織に追加されています"],
  ["duplicate_client_in_file", "同じ顧問先がファイル内にあります"],
  ["invalid_kind", "種類は department か client にしてください"],
]);

export function organizationImportErrorLabel(code: string): string {
  const label = ORGANIZATION_IMPORT_ERROR_LABELS.get(code);
  if (label === undefined) throw new Error(`Unknown organization import error code: ${code}`);
  return label;
}
