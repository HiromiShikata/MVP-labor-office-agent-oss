export const IMPORT_MAX_ROWS = 1000;

export type ImportRowReport = { line: number; status: "ok" | "error"; errors: string[] };

export const isImportHeader = (record: readonly string[], expected: readonly string[]) =>
  record.length === expected.length && record.every((field, index) => field.trim() === expected[index]);
