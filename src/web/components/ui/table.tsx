import type { TableHTMLAttributes } from "react";

export function Table({ className = "", compactOnNarrow = false, ...properties }: TableHTMLAttributes<HTMLTableElement> & { compactOnNarrow?: boolean }) {
  const narrowClassName = compactOnNarrow ? "[&_th]:text-balance max-sm:[&_th]:px-1 max-sm:[&_td]:px-1" : "";
  return <table className={`w-full text-left ${narrowClassName} ${className}`} {...properties} />;
}
export function TableHeader(properties: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className="[&_th]:h-10" {...properties} />;
}
export function TableBody(properties: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className="[&_tr:last-child]:border-0" {...properties} />;
}
export function TableRow(properties: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className="border-b border-[var(--color-border)]" {...properties} />;
}
export function TableHead({ className = "", ...properties }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={`p-2 font-medium ${className}`} {...properties} />;
}
export function TableCell({ className = "", ...properties }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={`p-2 ${className}`} {...properties} />;
}
