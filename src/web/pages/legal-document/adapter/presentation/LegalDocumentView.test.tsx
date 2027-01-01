import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { parseLegalDocumentBody } from "../../domain/legal-document";
import { LegalDocumentView } from "./LegalDocumentView";

describe("LegalDocumentView", () => {
  afterEach(cleanup);

  it("shows the heading, numbered item, and table of a ready version", () => {
    const blocks = parseLegalDocumentBody("# 題名\n1. 目的\n| 項目 | 内容 |\n|---|---|\n| 価格 | 無料 |");
    render(<LegalDocumentView title="利用規約" state={{ kind: "ready", name: "架空の版", effectiveDate: "2027年1月1日", blocks }} />);
    expect(screen.getByRole("heading", { level: 1, name: "利用規約" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "題名" })).toBeTruthy();
    expect(screen.getByText("架空の版（施行日 2027年1月1日）")).toBeTruthy();
    expect(screen.getByText("目的")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "内容" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "無料" })).toBeTruthy();
  });

  it("renders markup from the body as text and creates no element from it", () => {
    const blocks = parseLegalDocumentBody("<img src=x onerror=alert(1)>");
    const { container } = render(<LegalDocumentView title="利用規約" state={{ kind: "ready", name: "v", effectiveDate: "d", blocks }} />);
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });

  it.each([
    ["not-published", "準備中"],
    ["failed", "表示できません。時間をおいて再度お試しください。"],
  ] as const)("shows the %s state", (kind, message) => {
    render(<LegalDocumentView title="利用規約" state={{ kind }} />);
    expect(screen.getByText(message)).toBeTruthy();
  });
});
