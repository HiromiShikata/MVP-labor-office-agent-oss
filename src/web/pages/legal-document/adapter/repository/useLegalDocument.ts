import { useEffect, useState } from "react";
import type { TermsVersionKind } from "../../../../../domain/terms/terms-version";

export type LegalDocumentVersion = { name: string; effectiveAt: string; body: string };
export type LegalDocumentLoadState = { kind: "loading" } | { kind: "not-published" } | { kind: "failed" } | ({ kind: "ready" } & LegalDocumentVersion);

export async function fetchCurrentLegalDocument(termsKind: TermsVersionKind, fetcher: typeof fetch = fetch): Promise<LegalDocumentLoadState> {
  try {
    const response = await fetcher(`/api/terms/current?kind=${encodeURIComponent(termsKind)}`);
    if (response.status === 404) return { kind: "not-published" };
    if (!response.ok) return { kind: "failed" };
    const version = (await response.json()) as LegalDocumentVersion;
    return { kind: "ready", name: version.name, effectiveAt: version.effectiveAt, body: version.body };
  } catch {
    return { kind: "failed" };
  }
}

export function useLegalDocument(termsKind: TermsVersionKind): LegalDocumentLoadState {
  const [state, setState] = useState<LegalDocumentLoadState>({ kind: "loading" });
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void fetchCurrentLegalDocument(termsKind).then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [termsKind]);
  return state;
}
