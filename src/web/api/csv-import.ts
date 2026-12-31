export type CsvImportRow = { line: number; status: "ok" | "error"; errors: string[]; initialPassword?: string };

export type CsvImportResult = { ok: true; rows: CsvImportRow[] } | { ok: false; error: string; rows: CsvImportRow[] };

export async function postCsvImport(path: string, csv: string, confirm: boolean): Promise<CsvImportResult> {
  const response = await globalThis.fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ csv, confirm }),
  });
  const body = (await response.json()) as { rows?: CsvImportRow[]; error?: string };
  const rows = body.rows ?? [];
  if (response.ok) return { ok: true, rows };
  if (typeof body.error !== "string") throw new Error(`Import failed: ${response.status}`);
  return { ok: false, error: body.error, rows };
}

export const CSV_IMPORT_FAILED_MESSAGE = "CSV を取り込めません";

export function csvImportErrorMessage(error: string): string {
  if (error === "invalid_header") return "CSV の見出しが正しくありません";
  if (error === "empty_file") return "CSV ファイルが空です";
  if (error === "too_many_rows") return "1 回に取り込めるのは 1000 行までです";
  if (error === "rows_invalid") return "誤りのある行があります。修正してから取り込んでください";
  if (error === "forbidden") return "この操作は許可されていません";
  return CSV_IMPORT_FAILED_MESSAGE;
}
