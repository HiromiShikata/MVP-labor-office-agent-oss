import type { ReactNode } from "react";
import { useRef } from "react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { ModalDialog } from "../components/ui/modal-dialog";
import { Skeleton } from "../components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
export function PageTitle({ children }: { children: ReactNode }) {
  const titleReference = useRef<HTMLHeadingElement>(null);
  return (
    <h1 ref={titleReference} className="mb-6 text-2xl font-semibold">
      {children}
    </h1>
  );
}
export function StateMessage({ state, children }: { state: "loading-state" | "empty-state" | "error-state"; children: ReactNode }) {
  const messageRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={messageRef}>
      <Card data-testid={state} className="py-12 text-center">
        {state === "loading-state" ? <Skeleton className="mx-auto h-6 w-40" /> : children}
      </Card>
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  label = "検索",
  className = "mb-6",
  inputClassName = "mt-px",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  className?: string;
  inputClassName?: string;
}) {
  const inputReference = useRef<HTMLInputElement>(null);
  return (
    <label className={`block ${className}`} htmlFor="list-search">
      {label}
      <Input
        ref={inputReference}
        id="list-search"
        aria-label={label}
        className={`block w-full max-w-sm ${inputClassName}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
export function Pagination({ offset, limit, total, onChange }: { offset: number; limit: number; total: number; onChange: (offset: number) => void }) {
  if (total <= limit) return null;
  return (
    <div className="mt-4 flex justify-end gap-2">
      <Button variant="outline" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
        前へ
      </Button>
      <Button variant="outline" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
        次へ
      </Button>
    </div>
  );
}
export type CsvImportRowView = { line: number; status: "ok" | "error"; errors: string[]; initialPassword?: string };

type CsvImportDialogViewProperties = {
  title: string;
  rows: CsvImportRowView[] | null;
  committed: boolean;
  errorMessage: string | null;
  errorLabel: (code: string) => string;
  onFileChange: (file: File | null) => void;
  onConfirm: () => void;
  onClose: () => void;
};
export function CsvImportDialogView({ title, rows, committed, errorMessage, errorLabel, onFileChange, onConfirm, onClose }: CsvImportDialogViewProperties) {
  const canConfirm = !committed && rows !== null && rows.length > 0 && rows.every((row) => row.status === "ok");
  const showsPassword = committed && (rows ?? []).some((row) => Boolean(row.initialPassword));
  return (
    <ModalDialog title={title} onClose={onClose}>
      <div className="space-y-4 text-sm">
        {committed ? null : (
          <div>
            <label htmlFor="csv-import-file">CSV ファイル</label>
            <input
              id="csv-import-file"
              type="file"
              accept=".csv,text/csv"
              className="mt-1 block w-full rounded-[var(--radius)] border border-slate-300 p-2"
              onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
            />
          </div>
        )}
        {rows !== null && rows.length > 0 ? (
          <div className="max-h-72 overflow-y-auto rounded-[var(--radius)] border border-slate-200">
            <Table compactOnNarrow>
              <TableHeader>
                <TableRow>
                  <TableHead>行</TableHead>
                  <TableHead>状態</TableHead>
                  <TableHead>内容</TableHead>
                  {showsPassword ? <TableHead>初期パスワード</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.line}>
                    <TableCell>{`${row.line} 行目`}</TableCell>
                    <TableCell>{row.status === "ok" ? "OK" : "エラー"}</TableCell>
                    <TableCell>
                      {row.errors.map((code) => (
                        <p key={code}>{errorLabel(code)}</p>
                      ))}
                    </TableCell>
                    {showsPassword ? <TableCell>{row.initialPassword ? <code className="font-mono">{row.initialPassword}</code> : null}</TableCell> : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {errorMessage ? (
          <p role="alert" className="text-[var(--color-destructive)]">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={onClose}>
            {committed ? "閉じる" : "キャンセル"}
          </Button>
          {committed ? null : (
            <Button type="button" disabled={!canConfirm} onClick={onConfirm}>
              アップロード
            </Button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
