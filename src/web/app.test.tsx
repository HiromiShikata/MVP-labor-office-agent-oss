import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./app";

describe("App client route protection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("redirects a client opening an admin route to the portal without rendering an admin page", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    const replace = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/admin/consultations", replace } });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ role: "client", clientId: "client-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal/consultations"));
    expect(fetchMock).toHaveBeenCalledWith("/api/me");
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringMatching("/api/consultations"), expect.anything());
  });

  it("redirects a client opening the root route to the portal", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    const replace = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/", replace } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ role: "client", clientId: "client-1" }), { status: 200 })),
    );
    render(<App />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal/consultations"));
  });

  it.each(["/", "/admin/clients"])("routes a client-company principal with no role to the portal at %s in tenant mode", async (path) => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    const replace = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: path, replace } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ role: null, clientId: "client-1" }), { status: 200 })),
    );
    render(<App />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal/consultations"));
    expect(screen.queryByText("利用者情報を読み込めません")).toBeNull();
  });

  it("shows the login form to an anonymous visitor at /login", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/login", search: "", replace: vi.fn() } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })),
    );
    render(<App />);
    expect(await screen.findByLabelText("メールアドレス")).toBeTruthy();
    expect(screen.queryByText("利用者情報を読み込めません")).toBeNull();
  });

  it("moves an anonymous visitor at / to /login", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    const replace = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/", search: "", replace } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })),
    );
    render(<App />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("shows the client portal shell for a client-company principal with no role", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/portal/procedures", search: "", replace: vi.fn() } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input) === "/api/me" ? new Response(JSON.stringify({ role: null, clientId: "client-1" }), { status: 200 }) : new Response(null, { status: 404 }),
      ),
    );
    render(<App />);
    expect((await screen.findAllByText("顧問先ポータル")).length).toBeGreaterThan(0);
    expect(screen.queryByText("社労士事務所")).toBeNull();
    expect(screen.queryByText("利用者情報を読み込めません")).toBeNull();
  });

  it("shows the office shell for a staff principal with no role and no client in tenant mode", async () => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    const replace = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/admin/clients", search: "", replace } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ role: null, clientId: null }), { status: 200 })),
    );
    render(<App />);
    expect(await screen.findByRole("heading", { name: "顧問先", level: 1 })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.queryByText("顧問先ポータル")).toBeNull();
    expect(screen.queryByText("利用者情報を読み込めません")).toBeNull();
  });

  it.each([
    ["rejects", () => Promise.reject(new Error("offline"))],
    ["returns a non-success status", () => Promise.resolve(new Response(JSON.stringify({ role: "office" }), { status: 401 }))],
    ["returns an unknown role", () => Promise.resolve(new Response(JSON.stringify({ role: "unknown" }), { status: 200 }))],
    ["returns no role", () => Promise.resolve(new Response(JSON.stringify({}), { status: 200 }))],
  ])("shows no tenant UI when /api/me %s", async (_failure, principalResponse) => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/admin/consultations", search: "", replace: vi.fn() } });
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(principalResponse);
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByRole("heading", { name: "利用者情報を読み込めません", level: 1 })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("社労士事務所")).toBeNull();
    expect(screen.queryByText("顧問先ポータル")).toBeNull();
    expect(screen.queryByRole("heading", { name: /相談|手続き|顧問先|助成金候補|根拠|従業員/ })).toBeNull();
    expect(fetchMock.mock.calls.every(([input]) => String(input) === "/api/me")).toBe(true);
  });
});

const screenPaths = [
  "/",
  "/admin/consultations",
  "/admin/consultations/example",
  "/admin/procedures",
  "/admin/procedures/example",
  "/admin/clients",
  "/admin/clients/example",
  "/admin/subsidies",
  "/admin/evidence",
  "/portal/consultations",
  "/portal/consultations/example",
  "/portal/employees",
  "/portal/procedures",
  "/portal/procedures/example",
];

describe("App web screens flag", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["", "false"])("gates principal requests and client redirects when the flag is %s", async (flag) => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", flag);
    const replace = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: "/", search: "", replace } });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ role: "client", clientId: "client-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const view = render(<App />);
    expect(fetchMock).not.toHaveBeenCalledWith("/api/me");
    expect(await view.findByRole("heading", { name: "公開前です", level: 1 })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "false", "TRUE"])("shows a preparation notice for flag %s on every screen path", async (flag) => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", flag);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ role: "office" }), { status: 200 })),
    );

    for (const path of screenPaths) {
      Object.defineProperty(window, "location", { configurable: true, value: { pathname: path, search: "", replace: vi.fn() } });
      const view = render(<App />);
      const notice = await view.findByText(/公開前|準備中/);
      for (let element: HTMLElement | null = notice; element; element = element.parentElement) {
        expect(element.hidden).toBe(false);
        expect(getComputedStyle(element).display).not.toBe("none");
        expect(getComputedStyle(element).visibility).not.toBe("hidden");
        expect(getComputedStyle(element).opacity).not.toBe("0");
      }
      const pageHeadings = view.queryAllByRole("heading").filter((heading) => !/公開前|準備中/.test(heading.textContent ?? ""));
      expect(pageHeadings, `screen heading rendered at ${path}`).toHaveLength(0);
      view.unmount();
    }
  });

  it.each([
    ["/admin/consultations", "相談"],
    ["/admin/clients", "顧問先"],
  ])("renders the current screen at %s when enabled", async (path, heading) => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: path, search: "", replace: vi.fn() } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ role: "office" }), { status: 200 })),
    );
    const view = render(<App />);
    expect(await view.findByRole("heading", { name: heading, level: 1 })).toBeTruthy();
  });

  it.each([
    "/",
    "/admin/consultations",
    "/admin/consultations/example",
    "/admin/procedures",
    "/admin/procedures/example",
    "/admin/clients",
    "/admin/clients/example",
    "/admin/subsidies",
    "/admin/evidence",
    "/portal/consultations",
    "/portal/consultations/example",
    "/portal/employees",
    "/portal/procedures",
    "/portal/procedures/example",
    "/settings",
  ])("shows the tenant-free shell for SuperAdmin at %s without tenant requests", async (path) => {
    vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
    Object.defineProperty(window, "location", { configurable: true, value: { pathname: path, search: "", replace: vi.fn() } });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input) === "/api/me" ? new Response(JSON.stringify({ role: "SuperAdmin" }), { status: 200 }) : new Response(null, { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByRole("heading", { name: "テナントの業務画面はありません", level: 1 })).toBeTruthy();
    expect(screen.queryByText("社労士事務所")).toBeNull();
    expect(screen.queryByText("顧問先ポータル")).toBeNull();
    for (const label of ["相談", "手続き", "顧問先", "助成金候補", "根拠", "従業員", "設定"]) {
      expect(screen.queryByRole("link", { name: label })).toBeNull();
    }
    expect(screen.queryByRole("heading", { name: /相談|手続き|顧問先|助成金候補|根拠|従業員|設定/ })).toBeNull();
    expect(fetchMock.mock.calls.every(([input]) => String(input) === "/api/me")).toBe(true);
  });
});
