import type { TextareaHTMLAttributes } from "react";

export function Textarea({ className = "", ...properties }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`rounded-[var(--radius)] border border-[var(--color-border)] px-3 py-2 ${className}`} {...properties} />;
}
