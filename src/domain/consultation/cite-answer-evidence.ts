export type CitedAnswerEvidence = { body: string; citedEvidenceIds: string[] };

const internalEvidenceIdShape = String.raw`\d{3}[A-Z]{2}\d{10}(?:-\d+)+`;
const citationLabel = String.raw`(?:証拠|根拠|evidenceId|evidence)`;
const separatorsAtEdge = /^[\s、，,・;；]+|[\s、，,・;；]+$/g;
const parenthesizedGroup = /[ \u3000]*[（(]([^（）()\n]*)[）)]/g;

const escapeForRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function citeAnswerEvidence(input: { body: string; citedEvidenceIds: string[]; evidenceIds: string[] }): CitedAnswerEvidence {
  const retrievedIds = new Set(input.evidenceIds);
  const citedEvidenceIds = [...new Set(input.citedEvidenceIds)].filter((evidenceId) => retrievedIds.has(evidenceId));
  const numberByEvidenceId = new Map(citedEvidenceIds.map((evidenceId, index) => [evidenceId, index + 1] as const));
  const evidenceIdAlternation = [
    ...[...input.evidenceIds].sort((first, second) => second.length - first.length).map(escapeForRegExp),
    internalEvidenceIdShape,
  ].join("|");
  const evidenceIdPattern = new RegExp(`(?:${evidenceIdAlternation})`, "g");
  const markerOf = (evidenceId: string): string => {
    const citationNumber = numberByEvidenceId.get(evidenceId);
    return citationNumber === undefined ? "" : `[${citationNumber}]`;
  };
  const labelBeforeEvidenceId = new RegExp(`${citationLabel}\\s*[:：]\\s*(?=${evidenceIdAlternation})`, "g");
  const labelPattern = new RegExp(`${citationLabel}\\s*[:：]?`, "g");
  const withoutLabelBeforeId = input.body.replace(labelBeforeEvidenceId, "");
  const withGroupMarkers = withoutLabelBeforeId.replace(parenthesizedGroup, (group: string, content: string) => {
    const evidenceIdsInGroup = [...content.matchAll(evidenceIdPattern)].map((match) => match[0]);
    if (evidenceIdsInGroup.length === 0) return group;
    const rest = content.replace(evidenceIdPattern, "").replace(labelPattern, "").replace(separatorsAtEdge, "");
    const markers = [...new Set(evidenceIdsInGroup)].map(markerOf).join("");
    return `${rest ? `（${rest}）` : ""}${markers}`;
  });
  return { body: withGroupMarkers.replace(evidenceIdPattern, markerOf), citedEvidenceIds };
}
