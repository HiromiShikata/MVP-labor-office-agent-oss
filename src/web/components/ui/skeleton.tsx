import type { HTMLAttributes } from "react";

export function Skeleton({ className = "", ...properties }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`animate-pulse rounded bg-[var(--color-muted)] ${className}`} {...properties} />;
}
