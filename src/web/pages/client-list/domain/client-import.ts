const CLIENT_IMPORT_ERROR_LABELS = new Map<string, string>([
  ["column_count_mismatch", "項目数が見出しと合いません"],
  ["field_required", "未入力の項目があります"],
  ["field_too_long", "長すぎる項目があります"],
  ["duplicate_name_in_file", "同じ顧問先がファイル内にあります"],
  ["duplicate_client_name", "同じ名前の顧問先があります"],
]);

export function clientImportErrorLabel(code: string): string {
  const label = CLIENT_IMPORT_ERROR_LABELS.get(code);
  if (label === undefined) throw new Error(`Unknown client import error code: ${code}`);
  return label;
}
