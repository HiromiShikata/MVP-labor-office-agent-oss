const iconPaths = {
  consultations:
    "M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1",
  procedures:
    "M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8 M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1",
  clients:
    "M10 12h4 M10 8h4 M14 21v-3a2 2 0 0 0-4 0v3 M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2 M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16",
  employees: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3.128a4 4 0 0 1 0 7.744 M22 21v-2a4 4 0 0 0-3-3.87 M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
  subsidies: "M10 18v-7 M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z M14 18v-7 M18 18v-7 M3 22h18 M6 18v-7",
  evidence:
    "M12 5v16 M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z",
  pending: "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M12 6v6l4 2",
  automatic: "M12 8V4H8 M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z M2 14h2 M20 14h2 M15 13v2 M9 13v2",
  drafted:
    "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z M14 2v5a1 1 0 0 0 1 1h5 M9 15l2 2 4-4",
  collectingInformation:
    "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719 M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5 M12 17h.01",
  submissionWaiting: "M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z M20.7 3.3 9.34 14.66",
  reason: "M5 21V4 M5 5h12l-2 4 2 4H5",
  menu: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M9 3v18",
  chevronRight: "m9 18 6-6-6-6",
  chevronDown: "m6 9 6 6 6-6",
  lowConfidence: "m12 14 4-4 M3.34 19a10 10 0 1 1 17.32 0",
  insufficientEvidence:
    "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5 M12 17h.01",
  missingEvidence: "M5 5h14v14H5z M8 8l8 8 M16 8l-8 8",
  contradiction: "M5 5l14 14 M19 5L5 19",
  forbiddenCategory: "M12 3v18 M19 8l3 8a5 5 0 0 1-6 0zV7 M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1 M5 8l3 8a5 5 0 0 1-6 0zV7 M7 21h10",
  invalidModelOutput: "M12 4v10 M12 18v2 M5 5h14v14H5z",
  evidenceSearchFailed: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M15 15l5 5",
  aiBudgetExhausted: "M4 7h16v13H4z M8 7V5h8v2 M8 12h8",
  humanEdit: "M4 17.5V20h2.5L18.8 7.7l-2.5-2.5z M14.8 6.2l2.5 2.5",
  tenants: "M4 20V5h10v15 M14 9h6v11 M3 20h18 M7 9h2 M7 13h2",
  users: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 4-6 8-6s8 2 8 6",
  organizations: "M4 20V8h8v12 M12 12h8v8 M3 20h18 M7 11h1 M7 15h1 M15 15h1 M15 18h1",
  roles: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
  access: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  logout: "M9 4H5v16h4 M14 8l4 4-4 4 M18 12H9",
  fileCheck: "M14 3H6v18h12V7z M14 3v4h4 M9 14l2 2 4-4",
  send: "M22 2L11 13 M22 2l-7 20-4-9-9-4z",
} as const;
export type IconName = keyof typeof iconPaths;
export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

export function reasonIconName(reason: string): IconName {
  const names: Record<string, IconName> = {
    low_confidence: "lowConfidence",
    insufficient_evidence: "insufficientEvidence",
    missing_evidence: "missingEvidence",
    contradiction: "contradiction",
    forbidden_category: "forbiddenCategory",
    invalid_model_output: "invalidModelOutput",
    evidence_search_failed: "evidenceSearchFailed",
    ai_budget_exhausted: "aiBudgetExhausted",
  };
  return names[reason] ?? "reason";
}
