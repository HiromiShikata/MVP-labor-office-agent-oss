import { forwardRef, type InputHTMLAttributes } from "react";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className = "", ...properties }, reference) {
  return (
    <input ref={reference} className={`h-8 rounded-[var(--radius)] border border-[var(--color-border)] bg-transparent px-2.5 ${className}`} {...properties} />
  );
});
