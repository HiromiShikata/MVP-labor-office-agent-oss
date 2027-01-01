import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PortalStatusBadgeView } from "./PortalStatusBadgeView";

describe("PortalStatusBadgeView", () => {
  it.each([
    { tone: "info" as const, label: "回答済み", background: "bg-[#e0f2fe]", text: "text-[var(--color-status-info)]" },
    { tone: "warning" as const, label: "確認待ち", background: "bg-[#fef3c7]", text: "text-[var(--color-status-pending)]" },
    { tone: "success" as const, label: "完了", background: "bg-[#dcfce7]", text: "text-[var(--color-status-done)]" },
  ])("renders the approved $tone badge treatment", ({ tone, label, background, text }) => {
    render(<PortalStatusBadgeView tone={tone} label={label} />);
    const badge = screen.getByText(label);
    expect(badge.className).toContain("border-[var(--color-border)]");
    expect(badge.className).toContain(background);
    expect(badge.className).toContain(text);
    expect(badge.className).toContain("font-medium");
  });
});
