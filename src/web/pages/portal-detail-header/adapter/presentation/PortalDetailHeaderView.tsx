import type { ReactNode } from "react";

export function PortalDetailHeaderView({
  collectionLabel,
  collectionPath,
  title,
  badge,
}: {
  collectionLabel: string;
  collectionPath: string;
  title: string;
  badge: ReactNode;
}) {
  return (
    <header className="mb-6">
      <nav aria-label="パンくず" className="mb-6 flex flex-wrap items-center gap-x-1.5 text-sm leading-5">
        <a className="text-slate-600" href={collectionPath}>
          {collectionLabel}
        </a>
        <svg aria-hidden="true" className="size-3.5 shrink-0 text-slate-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="m9 18 6-6-6-6" />
        </svg>
        <span>{title}</span>
      </nav>
      <h1 className="mb-2 text-2xl font-semibold">{title}</h1>
      <div className="flex">{badge}</div>
    </header>
  );
}
