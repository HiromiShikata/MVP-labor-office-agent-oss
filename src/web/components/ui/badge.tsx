import type { HTMLAttributes } from "react";

export function Badge({ className = "", ...properties }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--color-border)] px-2 text-xs font-medium ${className}`}
      {...properties}
    />
  );
}
