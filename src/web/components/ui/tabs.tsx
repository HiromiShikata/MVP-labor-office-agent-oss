import type { ButtonHTMLAttributes, HTMLAttributes } from "react";

export function Tabs(properties: HTMLAttributes<HTMLDivElement>) {
  return <div {...properties} />;
}
export function TabsList({ className = "", ...properties }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`mb-6 inline-flex rounded-lg bg-[var(--color-muted)] p-[3px] ${className}`} role="tablist" {...properties} />;
}
export function TabsTrigger({ className = "", ...properties }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`h-[26px] whitespace-nowrap rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] text-sm font-medium text-[var(--color-muted-foreground)]/80 aria-selected:bg-[var(--color-background)] aria-selected:text-[var(--color-foreground)] aria-selected:shadow-sm ${className}`}
      role="tab"
      type="button"
      {...properties}
    />
  );
}
export function TabsContent(properties: HTMLAttributes<HTMLDivElement>) {
  return <div className="pt-3" {...properties} />;
}
