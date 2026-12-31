import type { ButtonHTMLAttributes } from "react";

type ButtonProperties = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" };

export function Button({ className = "", variant = "primary", ...properties }: ButtonProperties) {
  const variantClassName =
    variant === "outline"
      ? "border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)]"
      : "border border-[var(--color-border)] bg-[var(--color-primary)] text-white";
  return (
    <button
      className={`h-8 rounded-[var(--radius)] px-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${variantClassName} ${className}`}
      {...properties}
    />
  );
}
