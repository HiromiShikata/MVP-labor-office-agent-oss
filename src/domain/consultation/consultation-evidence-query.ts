export function consultationEvidenceQuery(input: { subject: string; body: string }): string {
  return `${input.subject} ${input.body}`;
}
