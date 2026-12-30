import { expandWithStatutoryTerms } from "../../domain/consultation/statutory-term-glossary";

export const EVIDENCE_SEARCH_LIMIT = 40;
export const EVIDENCE_FTS_SQL = `SELECT evidence.id,evidence.title,evidence.locator,evidence.source_url,evidence.body FROM evidence_fts JOIN evidence ON evidence.rowid=evidence_fts.rowid WHERE evidence_fts MATCH ? ORDER BY bm25(evidence_fts) LIMIT ${EVIDENCE_SEARCH_LIMIT}`;
const hiraganaOnly = /^[\u3040-\u309f]+$/u;
const commonQuestionTerms = ["労働基準法", "ですか", "です", "ますか", "ます", "当社", "について", "教えてください", "場合"];
const commonQuestionWindows = new Set(
  commonQuestionTerms.flatMap((term) => Array.from({ length: Math.max(0, term.length - 2) }, (_, index) => term.slice(index, index + 3))),
);
export function buildEvidenceMatchQuery(text: string): string | null {
  const normalized = expandWithStatutoryTerms(text);
  const runs = normalized.match(/[\p{L}\p{N}]+/gu) ?? [];
  const windows: string[] = [];
  for (const run of runs) {
    for (let index = 0; index <= run.length - 3; index += 1) {
      const window = run.slice(index, index + 3);
      if (hiraganaOnly.test(window) || commonQuestionWindows.has(window) || windows.includes(window)) continue;
      windows.push(window);
      if (windows.length === 80) break;
    }
    if (windows.length === 80) break;
  }
  return windows.length ? windows.map((window) => `body:"${window.replaceAll('"', '""')}"`).join(" OR ") : null;
}
