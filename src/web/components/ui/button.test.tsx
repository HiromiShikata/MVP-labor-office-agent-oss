import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("renders an accessible button", () => {
    render(<Button>実行</Button>);

    expect(screen.getByRole("button", { name: "実行" })).toBeTruthy();
  });

  it("renders the outline variant without primary styling and keeps the default variant unchanged", () => {
    const { rerender } = render(<Button variant="outline">編集</Button>);
    const outlineButton = screen.getByRole("button", { name: "編集" });
    expect(outlineButton.className).toContain("border");
    expect(outlineButton.className).toContain("bg-[var(--color-background)]");
    expect(outlineButton.className).not.toContain("bg-[var(--color-primary)]");
    expect(outlineButton.className).not.toContain("text-white");

    rerender(<Button>実行</Button>);
    const defaultButton = screen.getByRole("button", { name: "実行" });
    expect(defaultButton.className).toContain("bg-[var(--color-primary)]");
    expect(defaultButton.className).toContain("text-white");
  });
});
