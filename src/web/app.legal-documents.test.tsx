import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./app";

describe("App legal document routes", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("renders a legal page without asking for the principal", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/legal/terms", replace: vi.fn() } });
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    expect(await screen.findByText("準備中")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/me");
    expect(fetchMock).toHaveBeenCalledWith("/api/terms/current?kind=terms-of-service");
  });

  it("shows the legal links on the sign-in-required screen", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/", replace: vi.fn() } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 401 })),
    );
    render(<App />);
    await waitFor(() => expect(screen.getByText("利用者情報を読み込めません")).toBeTruthy());
    expect(screen.getByRole("link", { name: "利用規約" }).getAttribute("href")).toBe("/legal/terms");
    expect(screen.getByRole("link", { name: "プライバシーポリシー" }).getAttribute("href")).toBe("/legal/privacy");
    expect(screen.getByRole("link", { name: "特定商取引法に基づく表示" }).getAttribute("href")).toBe("/legal/specified-commercial-transactions");
  });
});
