export type EvidenceRecord = {
  id: string;
  kind: "law" | "guidance";
  title: string;
  locator: string;
  sourceUrl: string;
  sourceVersion: string;
  effectiveOn: string | null;
  excerpt?: string;
  body?: string;
};
