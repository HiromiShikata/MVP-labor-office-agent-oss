import type { Context } from "hono";

type ImportBody = { csv: string; confirm: boolean };

export const readImportBody = async (c: Context): Promise<ImportBody | null> => {
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    return null;
  }
  if (typeof input !== "object" || input === null) return null;
  const { csv, confirm } = input as { csv?: unknown; confirm?: unknown };
  if (typeof csv !== "string" || typeof confirm !== "boolean") return null;
  return { csv, confirm };
};

type ImportResult =
  | { ok: true; rows: unknown[]; importedCount: number; uploadRecordId: string | null }
  | { ok: false; error: "rows_invalid"; rows: unknown[] }
  | { ok: false; error: "forbidden" | "empty_file" | "invalid_header" | "too_many_rows" };

export const importResponse = (c: Context, result: ImportResult) => {
  if (result.ok) return c.json({ rows: result.rows, importedCount: result.importedCount, uploadRecordId: result.uploadRecordId });
  if (result.error === "rows_invalid") return c.json({ error: "rows_invalid", rows: result.rows, importedCount: 0, uploadRecordId: null }, 422);
  return c.json({ error: result.error }, result.error === "forbidden" ? 403 : 400);
};
