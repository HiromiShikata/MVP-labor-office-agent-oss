import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LegalDocumentLinks } from "./LegalDocumentLinks";

describe("LegalDocumentLinks", () => {
  afterEach(cleanup);

  it("links to the three fixed legal document paths", () => {
    render(<LegalDocumentLinks />);
    expect(screen.getByRole("link", { name: "利用規約" }).getAttribute("href")).toBe("/legal/terms");
    expect(screen.getByRole("link", { name: "プライバシーポリシー" }).getAttribute("href")).toBe("/legal/privacy");
    expect(screen.getByRole("link", { name: "特定商取引法に基づく表示" }).getAttribute("href")).toBe("/legal/specified-commercial-transactions");
  });
});
