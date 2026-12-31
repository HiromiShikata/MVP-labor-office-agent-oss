import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("AppShell with tenant principal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, "", "/");
  });

  it("shows only the management items the user's scopes allow and a logout button", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          id: "user-1",
          tenantId: "tenant-1",
          email: "staff@example.com",
          role: null,
          operations: [{ operation: "role-manage", visibility: "tenant" }],
        }),
      ),
    );
    render(<AppShell>content</AppShell>);

    await screen.findByRole("link", { name: "ユーザー" });
    expect(screen.getByRole("link", { name: "ロールと権限" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "組織" })).toBeNull();
    expect(screen.queryByRole("link", { name: "テナント" })).toBeNull();
    expect(screen.queryByRole("link", { name: "相談" })).toBeNull();
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeTruthy();
  });

  it("opens the drawer when the URL asks for menu=open on a narrow screen", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ id: "user-1", tenantId: "tenant-1", email: "owner@example.com", role: "Owner", operations: [] })),
    );
    window.history.pushState({}, "", "/admin/consultations?menu=open");
    render(<AppShell>content</AppShell>);

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("link", { name: "ユーザー" })).toBeTruthy();
  });

  it("sends a signed-out visitor to /login when /api/me answers 401", async () => {
    const replace = vi.fn();
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "unauthorized" }, 401)),
    );
    Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, pathname: "/manage/users", replace } });
    render(<AppShell>content</AppShell>);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    Object.defineProperty(window, "location", { configurable: true, value: window.location });
  });

  it("posts logout and leaves for /login", async () => {
    const replace = vi.fn();
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) =>
      input === "/api/auth/logout" && init?.method === "POST"
        ? new Response(null, { status: 204 })
        : jsonResponse({ id: "user-1", tenantId: "tenant-1", email: "owner@example.com", role: "Owner", operations: [] }),
    );
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, pathname: "/manage/users", search: "", replace } });
    render(<AppShell>content</AppShell>);

    fireEvent.click(await screen.findByRole("button", { name: "ログアウト" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
    Object.defineProperty(window, "location", { configurable: true, value: window.location });
  });
});
