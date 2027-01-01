import { Icon } from "./icon";

export function Breadcrumb({ parent, current }: { parent: { label: string; href: string }; current: string }) {
  return (
    <nav aria-label="パンくず" className="mb-6 flex items-center gap-1.5 text-sm leading-5">
      <a className="text-slate-600" href={parent.href}>
        {parent.label}
      </a>
      <Icon name="chevronRight" className="size-3.5 text-slate-600" />
      <span aria-current="page">{current}</span>
    </nav>
  );
}
