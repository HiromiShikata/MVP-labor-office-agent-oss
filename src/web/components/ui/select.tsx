import type { SelectHTMLAttributes } from "react";

export function Select({ className = "", ...properties }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`h-8 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 ${className}`} {...properties} />
  );
}
