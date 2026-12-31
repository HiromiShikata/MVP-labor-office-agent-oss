import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoleOperation } from "../domain/role/role-operation";
import { App } from "./app";

const originalLocation = window.location;

beforeEach(() => {
  vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
});

const roleUser = (...operations: RoleOperation[]) => ({ role: "office", operations: operations.map((operation) => ({ operation, visibility: "tenant" })) });
const superAdmin = { role: "SuperAdmin", operations: [] };

function openApp(path: string, me: unknown) {
  const replace = vi.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { pathname: path, search: "", href: `http://localhost${path}`, origin: "http://localhost", replace },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      const body = pathname === "/api/me" ? me : { error: "not found" };
      return new Response(JSON.stringify(body), { status: pathname === "/api/me" ? 200 : 404 });
    }),
  );
  render(<App />);
  return replace;
}

describe("App tenant route guard", () => {
  it.each([
    ["SuperAdmin", superAdmin, "/manage/users"],
    ["SuperAdmin", superAdmin, "/manage/settings"],
    ["SuperAdmin", superAdmin, "/admin/consultations"],
    ["SuperAdmin", superAdmin, "/portal"],
    ["SuperAdmin", superAdmin, "/portal/consultations"],
    ["role user", roleUser("role-manage"), "/admin/consultations"],
    ["role user", roleUser("role-manage"), "/admin/consultations/c1"],
    ["role user", roleUser("role-manage"), "/manage/organizations"],
    ["role user", roleUser("role-manage"), "/manage/settings"],
    ["role user", roleUser("role-manage"), "/manage/tenants"],
    ["role user", roleUser("role-manage"), "/portal"],
    ["role user", roleUser("consultation-view"), "/portal/consultations"],
    ["role user without grants", roleUser(), "/"],
  ])("shows the forbidden page to %s %j at %s", async (_name, me, path) => {
    const replace = openApp(path, me);
    expect(await screen.findByRole("heading", { name: "権限がありません" })).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ["SuperAdmin", superAdmin, "/manage/tenants", "テナント"],
    ["role user", roleUser("role-manage"), "/manage/roles", "ロールと権限"],
    ["role user", roleUser("client-and-employee-register"), "/admin/clients", "顧問先"],
    ["role user", roleUser("organization-manage"), "/manage/organizations", "組織管理"],
  ])("renders the permitted screen for %s %j at %s", async (_name, me, path, heading) => {
    openApp(path, me);
    expect(await screen.findByRole("heading", { level: 1, name: new RegExp(heading) })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "権限がありません" })).toBeNull();
  });

  it.each([
    ["SuperAdmin", superAdmin, "/manage/tenants"],
    ["role user with user-manage", roleUser("user-manage"), "/manage/users"],
    ["role user with subsidy grant", roleUser("subsidy-candidate-view-update"), "/admin/subsidies"],
    ["role user with both", roleUser("user-manage", "consultation-view"), "/admin/consultations"],
  ])("redirects / for %s %j to %s", async (_name, me, target) => {
    const replace = openApp("/", me);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(target));
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
