export type ProposedArticle = { lawTitle: string; locator: string };
export const ARTICLE_PROPOSAL_MODEL = "claude-sonnet-5-5";
export type ArticleProposal = { articles: ProposedArticle[]; inputTokens?: number; outputTokens?: number };

export function buildArticleProposalPrompt(input: { subject: string; body: string }): { system: string; user: string } {
  const system = [
    "Identify the Japanese statutes and article numbers relevant to the consultation question.",
    'Return only a JSON object in this form: {"articles":[{"lawTitle":"...","locator":"第N条"}]}',
  ].join(" ");
  return { system, user: JSON.stringify({ subject: input.subject, body: input.body }) };
}

export function parseArticleProposalText(text: string): ProposedArticle[] {
  const trimmedText = text.trim();
  const fencedMatch = trimmedText.match(/```(?:json)?\r?\n([\s\S]*?)\r?\n```/);
  const sourceText = fencedMatch ? fencedMatch[1] : trimmedText;
  if (sourceText.trimStart().startsWith("[")) throw new SyntaxError("Article proposal must be a JSON object");
  const objectStart = sourceText.indexOf("{");
  if (objectStart === -1) throw new SyntaxError("Article proposal must contain a JSON object");

  let objectDepth = 0;
  let isInsideString = false;
  let isEscaped = false;
  let objectEnd = -1;
  for (let characterIndex = objectStart; characterIndex < sourceText.length; characterIndex += 1) {
    const character = sourceText[characterIndex];
    if (isInsideString) {
      if (isEscaped) {
        isEscaped = false;
      } else if (character === "\\") {
        isEscaped = true;
      } else if (character === '"') {
        isInsideString = false;
      }
      continue;
    }
    if (character === '"') {
      isInsideString = true;
    } else if (character === "{") {
      objectDepth += 1;
    } else if (character === "}") {
      objectDepth -= 1;
      if (objectDepth === 0) {
        objectEnd = characterIndex + 1;
        break;
      }
    }
  }
  if (objectEnd === -1) throw new SyntaxError("Article proposal must contain a complete JSON object");

  const jsonText = sourceText.slice(objectStart, objectEnd);
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new SyntaxError("Article proposal must be a JSON object");
  const value = parsed as Record<string, unknown>;
  if (!Array.isArray(value.articles)) throw new SyntaxError("Article proposal articles must be an array");
  return value.articles.filter(
    (article): article is ProposedArticle =>
      !!article &&
      typeof article === "object" &&
      typeof (article as Record<string, unknown>).lawTitle === "string" &&
      (article as Record<string, unknown>).lawTitle !== "" &&
      typeof (article as Record<string, unknown>).locator === "string" &&
      (article as Record<string, unknown>).locator !== "",
  );
}
