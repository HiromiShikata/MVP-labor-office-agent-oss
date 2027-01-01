import { LEGAL_DOCUMENT_LINKS } from "../../domain/legal-document";

export function LegalDocumentLinks() {
  return (
    <nav aria-label="法的情報" className="mx-auto flex w-full max-w-3xl flex-wrap gap-x-4 gap-y-2 px-4 py-4 text-sm">
      {LEGAL_DOCUMENT_LINKS.map((link) => (
        <a key={link.path} href={link.path} className="underline">
          {link.title}
        </a>
      ))}
    </nav>
  );
}
