export type LawSplitContext = { lawId: string; lawTitle: string; fetchedAt: string; sourceUrl: string };
export type LawArticleEntry = LawSplitContext & { articleNumber: string; paragraphNumber: string; body: string };
type LawNode = { tag?: string; attr?: { Num?: string }; children?: unknown[] };
function walk(node: unknown): LawNode[] {
  if (!node || typeof node !== "object") return [];
  const current = node as LawNode;
  return [current, ...(current.children ?? []).flatMap(walk)];
}
function text(node: unknown): string {
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object") return "";
  return ((node as LawNode).children ?? []).map(text).join("");
}
export function splitLawArticles(lawFullText: unknown, context: LawSplitContext): LawArticleEntry[] {
  const main = walk(lawFullText).find((node) => node.tag === "MainProvision");
  if (!main) return [];
  return walk(main)
    .filter((node) => node.tag === "Article")
    .flatMap((article) => {
      const articleNumber = article.attr?.Num ?? "";
      return (article.children ?? [])
        .filter((node): node is LawNode => Boolean(node && typeof node === "object" && (node as LawNode).tag === "Paragraph"))
        .map((paragraph) => ({ articleNumber, paragraphNumber: paragraph.attr?.Num ?? "1", body: text(paragraph), ...context }))
        .filter((entry) => entry.body.length > 0);
    });
}
