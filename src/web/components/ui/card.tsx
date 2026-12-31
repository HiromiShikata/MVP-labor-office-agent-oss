import type { HTMLAttributes } from "react";

export function Card({ className = "", ...properties }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-xl bg-[var(--color-card)] p-4 ring-1 ring-[var(--color-foreground)]/10 ${className}`} {...properties} />;
}
export function CardHeader(properties: HTMLAttributes<HTMLDivElement>) {
  return <div className="mb-3" {...properties} />;
}
export function CardTitle(properties: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className="font-semibold" {...properties} />;
}
export function CardContent(properties: HTMLAttributes<HTMLDivElement>) {
  return <div {...properties} />;
}
export const ringCardClassName = "!rounded-xl !border-0 !shadow-none ring-1 ring-slate-900/10 text-sm leading-5";
