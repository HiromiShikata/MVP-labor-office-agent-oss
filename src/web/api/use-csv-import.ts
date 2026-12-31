import { useState } from "react";
import { CSV_IMPORT_FAILED_MESSAGE, type CsvImportRow, csvImportErrorMessage, postCsvImport } from "./csv-import";

type CsvImportState = { csv: string | null; rows: CsvImportRow[] | null; committed: boolean; errorMessage: string | null };
const initialState: CsvImportState = { csv: null, rows: null, committed: false, errorMessage: null };

export function useCsvImport(path: string, onImported: () => void) {
  const [state, setState] = useState<CsvImportState>(initialState);
  const runImport = async (csv: string, confirm: boolean): Promise<Omit<CsvImportState, "csv">> => {
    try {
      const result = await postCsvImport(path, csv, confirm);
      return { rows: result.rows, committed: result.ok && confirm, errorMessage: result.ok ? null : csvImportErrorMessage(result.error) };
    } catch {
      return { rows: null, committed: false, errorMessage: CSV_IMPORT_FAILED_MESSAGE };
    }
  };
  const chooseFile = async (file: File | null) => {
    if (file === null) {
      setState(initialState);
      return;
    }
    const csv = await file.text();
    setState({ csv, ...(await runImport(csv, false)) });
  };
  const confirm = async () => {
    if (state.csv === null) return;
    const outcome = await runImport(state.csv, true);
    setState((current) => ({ ...current, ...outcome }));
    if (outcome.committed) onImported();
  };
  const close = () => setState(initialState);
  return { ...state, chooseFile, confirm, close };
}
