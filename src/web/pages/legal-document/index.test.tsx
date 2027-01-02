import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalDocumentPage } from "./index";

const version = { name: "架空の版", effectiveAt: "2026-12-31T15:00:00.000Z", body: "# 架空\n1. 本文" };

describe("LegalDocumentPage", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("requests the current version of the kind without any session and renders it with the effective date in Japan time", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(version), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<LegalDocumentPage termsKind="privacy-policy" />);
    expect(await screen.findByText("架空の版（施行日 2027年1月1日）")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/terms/current?kind=privacy-policy");
    expect(screen.getByRole("heading", { level: 1, name: "プライバシーポリシー" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "法的情報" })).toBeTruthy();
  });

  it("shows the not-published state when the server has no current version", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "no effective version" }), { status: 404 })),
    );
    render(<LegalDocumentPage termsKind="terms-of-service" />);
    expect(await screen.findByText("準備中")).toBeTruthy();
  });

  it("shows the error state when the request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    render(<LegalDocumentPage termsKind="specified-commercial-transactions" />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  });

  it("shows the error state when the network is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network down");
      }),
    );
    render(<LegalDocumentPage termsKind="terms-of-service" />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  });
});
