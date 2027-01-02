import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

describe("AppShell", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("keeps the wide sidebar visible and toggles its 256px layout without opening a dialog", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role: "office", clientId: null })),
    );
    render(<AppShell>content</AppShell>);
    await screen.findByText("社労士事務所");
    expect(screen.getByRole("complementary")).toBeTruthy();
    expect(screen.getByRole("main").className).toContain("md:ml-[256px]");
    fireEvent.click(screen.getByRole("button", { name: "メニュー" }));
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("main").className).not.toContain("md:ml-[256px]");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "メニュー" }));
    expect(screen.getByRole("complementary")).toBeTruthy();
  });

  it("renders no menu item while /api/me is still loading", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    render(<AppShell>content</AppShell>);
    expect(screen.getByRole("status").textContent).toBe("読み込み中");
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.queryByText("社労士事務所")).toBeNull();
  });

  it("shows only the portal menu to a client contact and never the office menu", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    let resolveMe: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (resolveMe = resolve))),
    );
    render(<AppShell>content</AppShell>);
    resolveMe(jsonResponse({ role: "client", kind: "client", clientId: "client-1" }));
    await screen.findByRole("link", { name: "従業員" });
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/portal/consultations", "/portal/employees", "/portal/procedures"]);
    expect(screen.queryByRole("link", { name: "顧問先" })).toBeNull();
    expect(screen.queryByText("社労士事務所")).toBeNull();
  });

  it("labels the evidence page 根拠 in the office navigation as approved", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role: "office", clientId: null })),
    );
    render(<AppShell>content</AppShell>);
    await screen.findByText("社労士事務所");
    expect(screen.getByRole("link", { name: "根拠" }).getAttribute("href")).toBe("/admin/evidence");
  });

  it("shows the office navigation for a tenant user session whose role is Owner", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ id: "user-1", tenantId: "umino", email: "owner@example.com", role: "Owner" })),
    );
    render(<AppShell>content</AppShell>);
    await screen.findByText("社労士事務所");
    expect(screen.queryByText("顧問先ポータル")).toBeNull();
  });

  it("opens and closes the navigation dialog on narrow screens", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role: "client", clientId: "client-1" })),
    );
    render(<AppShell>content</AppShell>);
    await screen.findByText("顧問先ポータル");
    expect(screen.queryByRole("complementary")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "メニュー" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("dialog").getAttribute("role")).toBe("dialog");
    fireEvent.click(screen.getByRole("button", { name: "メニューを閉じる" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
  it("keeps the menu button available and toggles its expanded state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role: "office", clientId: null })),
    );
    render(<AppShell>content</AppShell>);

    const menu = await screen.findByRole("button", { name: "メニュー" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps client navigation free of office items before and after principal resolution", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    let resolvePrincipal: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (resolvePrincipal = resolve))),
    );
    window.history.pushState({}, "", "/portal/consultations");
    render(<AppShell>content</AppShell>);
    expect(screen.queryByText("顧問先")).toBeNull();
    expect(screen.queryByText("助成金候補")).toBeNull();
    expect(screen.queryByText("根拠")).toBeNull();
    resolvePrincipal(jsonResponse({ role: "client", clientId: "client-1" }));
    await screen.findByText("顧問先ポータル");
    expect(screen.queryByText("顧問先")).toBeNull();
    expect(screen.queryByText("助成金候補")).toBeNull();
    expect(screen.queryByText("根拠")).toBeNull();
  });

  it("shows the office navigation only after principal resolution", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    let resolvePrincipal: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (resolvePrincipal = resolve))),
    );
    window.history.pushState({}, "", "/admin/consultations");
    render(<AppShell>content</AppShell>);
    expect(screen.queryByRole("link", { name: "顧問先" })).toBeNull();
    expect(screen.queryByRole("link", { name: "助成金候補" })).toBeNull();
    expect(screen.queryByRole("link", { name: "根拠" })).toBeNull();
    resolvePrincipal(jsonResponse({ role: "office", clientId: null }));
    await screen.findByText("社労士事務所");
    expect(screen.getByRole("link", { name: "顧問先" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "助成金候補" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "根拠" })).toBeTruthy();
  });

  it("renders the office identity, navigation icons, current link, and Japanese weekday date", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role: "office", clientId: null })),
    );
    window.history.pushState({}, "", "/admin/consultations");
    render(<AppShell>content</AppShell>);

    await screen.findByText("社労士事務所");
    expect(screen.getAllByText(/労務アシスト/)).toHaveLength(1);
    expect(screen.getAllByText("社労士事務所")).toHaveLength(1);

    const links = screen.getAllByRole("link");
    for (const link of links) {
      const icon = link.querySelector("svg");
      expect(icon).toBeTruthy();
      expect(icon?.getAttribute("aria-hidden")).toBe("true");
      if (link.getAttribute("href") === window.location.pathname) {
        expect(link.getAttribute("aria-current")).toBe("page");
      } else {
        expect(link.getAttribute("aria-current")).toBeNull();
      }
    }

    expect(screen.getByText(/\d{4}年\d{1,2}月\d{1,2}日/)).toBeTruthy();
  });

  it("keeps the portal consultation navigation item current on a detail route", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role: "client", clientId: "client-1" })),
    );
    window.history.pushState({}, "", "/portal/consultations/consultation-1");
    render(<AppShell>content</AppShell>);
    await screen.findByText("顧問先ポータル");
    expect(screen.getByRole("link", { name: "相談" }).getAttribute("aria-current")).toBe("page");
  });

  it.each([
    { path: "/admin/consultations", role: "office" },
    { path: "/admin/consultations/consultation-1", role: "office" },
    { path: "/portal/consultations", role: "client" },
    { path: "/portal/consultations/consultation-1", role: "client" },
    { path: "/admin/clients", role: "office" },
  ])("does not render a sample-data label on path $path", async ({ path, role }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ role, clientId: null })),
    );
    window.history.pushState({}, "", path);
    render(<AppShell>content</AppShell>);
    await screen.findByText(role === "client" ? "顧問先ポータル" : "社労士事務所");
    expect(screen.queryByText("サンプルデータ")).toBeNull();
    expect(screen.queryByTestId("data-source-footer")).toBeNull();
  });
});
