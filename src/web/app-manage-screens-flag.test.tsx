import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./app";

const screens: Array<{ path: string; role: "Owner" | "SuperAdmin"; heading: string }> = [
  { path: "/login", role: "Owner", heading: "ログイン" },
  { path: "/manage/tenants", role: "SuperAdmin", heading: "テナント管理" },
  { path: "/manage/users", role: "Owner", heading: "ユーザー管理" },
  { path: "/manage/organizations", role: "Owner", heading: "組織管理" },
  { path: "/manage/roles", role: "Owner", heading: "ロールと権限" },
  { path: "/manage/organization-access", role: "Owner", heading: "閲覧できる組織" },
  { path: "/manage/settings", role: "Owner", heading: "設定" },
  { path: "/manage/agent-runs", role: "Owner", heading: "AI 利用記録" },
];

const openScreen = (path: string, role: "Owner" | "SuperAdmin", flag: string | undefined) => {
  vi.stubEnv("VITE_WEB_SCREENS_ENABLED", flag);
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { pathname: path, search: "", href: `http://localhost${path}`, origin: "http://localhost", replace: vi.fn() },
  });
  const fetchMock = vi.fn(async (input: string) =>
    input === "/api/me"
      ? new Response(JSON.stringify({ role, operations: [] }), { status: 200 })
      : new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return { view: render(<App />), fetchMock };
};

describe("App login and management screens flag", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(screens)("shows only the preparation notice at $path when the flag is off", async ({ path, role }) => {
    for (const flag of [undefined, "false"]) {
      const { view, fetchMock } = openScreen(path, role, flag);
      expect(await view.findByRole("heading", { name: "公開前です", level: 1 })).toBeTruthy();
      expect(view.container.textContent).toBe("公開前です");
      expect(fetchMock).not.toHaveBeenCalled();
      view.unmount();
    }
  });

  it.each(screens)("shows the screen at $path when the flag is on", async ({ path, role, heading }) => {
    const { view } = openScreen(path, role, "true");
    expect(await view.findByRole("heading", { name: heading, level: 1 })).toBeTruthy();
    expect(view.queryByText("公開前です")).toBeNull();
  });
});
