import type { TermsVersionKind } from "../../../domain/terms/terms-version";
import { LegalDocumentLinks } from "./adapter/presentation/LegalDocumentLinks";
import { LegalDocumentView, type LegalDocumentViewState } from "./adapter/presentation/LegalDocumentView";
import { useLegalDocument } from "./adapter/repository/useLegalDocument";
import { LEGAL_DOCUMENT_TITLE_BY_KIND, parseLegalDocumentBody } from "./domain/legal-document";

const effectiveDate = (effectiveAt: string) =>
  new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric" }).format(new Date(effectiveAt));

export function LegalDocumentPage({ termsKind }: { termsKind: TermsVersionKind }) {
  const loaded = useLegalDocument(termsKind);
  const state: LegalDocumentViewState =
    loaded.kind === "ready"
      ? { kind: "ready", name: loaded.name, effectiveDate: effectiveDate(loaded.effectiveAt), blocks: parseLegalDocumentBody(loaded.body) }
      : loaded;
  return (
    <>
      <LegalDocumentView title={LEGAL_DOCUMENT_TITLE_BY_KIND[termsKind]} state={state} />
      <LegalDocumentLinks />
    </>
  );
}
