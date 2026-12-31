import { describe, expect, it } from "vitest";
import { designTokens } from "./tokens";

describe("designTokens", () => {
  it("provides the approved design system values", () => {
    expect(designTokens).toEqual({
      color: {
        primary: "#245B8F",
        background: "#F8FAFC",
        foreground: "#172B3A",
        statusPending: "#854D0E",
        statusDone: "#166534",
        statusInfo: "#075985",
      },
      fontFamily: "Noto Sans JP",
      fontSizePx: 14,
      spacingUnitPx: 4,
      radiusPx: 8,
      sidebarWidthPx: 256,
    });
  });
});
