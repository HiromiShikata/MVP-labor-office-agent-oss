const OPENING_BRACKETS = new Set(["（", "(", "「", "『"]);
const CLOSING_BRACKETS = new Set(["）", ")", "」", "』"]);

export const articleExcerpt = (body: string): string => {
  let depth = 0;
  const sentences: string[] = [];
  let sentenceStart = 0;
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (OPENING_BRACKETS.has(character)) depth += 1;
    else if (CLOSING_BRACKETS.has(character)) depth = Math.max(0, depth - 1);
    else if (character === "。" && depth === 0) {
      sentences.push(body.slice(sentenceStart, index + 1));
      sentenceStart = index + 1;
    }
  }
  if (sentenceStart < body.length) sentences.push(body.slice(sentenceStart));
  if (sentences.length === 0) return `${body}…`;
  const keepsSecondSentence = sentences.length >= 3 && /^\s*(?:但し|ただし)/.test(sentences[2]);
  const sentenceLimit = keepsSecondSentence ? 2 : 1;
  const kept = sentences.slice(0, sentenceLimit).join("");
  return `${kept}…`;
};
