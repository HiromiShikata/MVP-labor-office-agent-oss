export type PortalStatusTone = "info" | "warning" | "success";

const toneClassNames: Record<PortalStatusTone, string> = {
  info: "border-[var(--color-border)] bg-[#e0f2fe] text-[var(--color-status-info)]",
  warning: "border-[var(--color-border)] bg-[#fef3c7] text-[var(--color-status-pending)]",
  success: "border-[var(--color-border)] bg-[#dcfce7] text-[var(--color-status-done)]",
};

const toneIconPaths: Record<PortalStatusTone, string> = {
  info: "M12 8V4H8 M5 8h14v12H5z M2 14h3 M19 14h3 M9 13v2 M15 13v2",
  warning: "M7.9 20A9 9 0 1 0 4 16.1L2 22z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01",
  success: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8.5 12l2.5 2.5 4.5-5",
};

export function PortalStatusBadgeView({ tone, label }: { tone: PortalStatusTone; label: string }) {
  return (
    <span className={`inline-flex h-5 items-center gap-1 rounded-full border px-2 text-xs font-medium whitespace-nowrap ${toneClassNames[tone]}`}>
      <svg
        aria-hidden="true"
        className="size-3 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <path d={toneIconPaths[tone]} />
      </svg>
      {label}
    </span>
  );
}
