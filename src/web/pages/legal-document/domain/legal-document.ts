import type { TermsVersionKind } from "../../../../domain/terms/terms-version";

export type LegalDocumentPath = "/legal/terms" | "/legal/privacy" | "/legal/specified-commercial-transactions";

export const LEGAL_DOCUMENT_KIND_BY_PATH: Record<LegalDocumentPath, TermsVersionKind> = {
  "/legal/terms": "terms-of-service",
  "/legal/privacy": "privacy-policy",
  "/legal/specified-commercial-transactions": "specified-commercial-transactions",
};

export const LEGAL_DOCUMENT_TITLE_BY_KIND: Record<TermsVersionKind, string> = {
  "terms-of-service": "利用規約",
  "privacy-policy": "プライバシーポリシー",
  "specified-commercial-transactions": "特定商取引法に基づく表示",
};

export const LEGAL_DOCUMENT_LINKS: readonly { path: LegalDocumentPath; title: string }[] = [
  { path: "/legal/terms", title: LEGAL_DOCUMENT_TITLE_BY_KIND["terms-of-service"] },
  { path: "/legal/privacy", title: LEGAL_DOCUMENT_TITLE_BY_KIND["privacy-policy"] },
  { path: "/legal/specified-commercial-transactions", title: LEGAL_DOCUMENT_TITLE_BY_KIND["specified-commercial-transactions"] },
];

export const legalDocumentKindOfPath = (pathname: string): TermsVersionKind | null =>
  Object.hasOwn(LEGAL_DOCUMENT_KIND_BY_PATH, pathname) ? LEGAL_DOCUMENT_KIND_BY_PATH[pathname as LegalDocumentPath] : null;

export type LegalDocumentTableCell = { key: string; text: string };
export type LegalDocumentTableRow = { key: string; cells: LegalDocumentTableCell[] };
export type LegalDocumentBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "numberedItem"; number: string; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "table"; header: LegalDocumentTableRow; rows: LegalDocumentTableRow[] };

const HEADING = /^(#{1,3})\s+(.+)$/;
const NUMBERED_ITEM = /^(\d+)[.．)）]\s*(.+)$/;
const SEPARATOR_CELL = /^:?-{3,}:?$/;

const splitTableRow = (line: string): string[] =>
  line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
const keyedRow = (key: string, texts: string[]): LegalDocumentTableRow => ({
  key,
  cells: texts.map((text, index) => ({ key: String(index), text })),
});

export const parseLegalDocumentBody = (body: string): LegalDocumentBlock[] => {
  const blocks: LegalDocumentBlock[] = [];
  let table: string[][] | null = null;
  const flushTable = () => {
    if (table === null) return;
    const [header = [], ...rows] = table;
    blocks.push({
      kind: "table",
      header: keyedRow("header", header),
      rows: rows.map((cells, index) => keyedRow(String(index), cells)),
    });
    table = null;
  };
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("|")) {
      const cells = splitTableRow(line);
      if (table === null) table = [];
      if (!cells.every((cell) => SEPARATOR_CELL.test(cell))) table.push(cells);
      continue;
    }
    flushTable();
    if (line === "") continue;
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length as 1 | 2 | 3, text: heading[2] });
      continue;
    }
    const item = NUMBERED_ITEM.exec(line);
    if (item) {
      blocks.push({ kind: "numberedItem", number: `${item[1]}.`, text: item[2] });
      continue;
    }
    blocks.push({ kind: "paragraph", text: line });
  }
  flushTable();
  return blocks;
};
