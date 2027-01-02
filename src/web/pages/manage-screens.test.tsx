import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManageOrganizationsPage } from "./manage-organizations";
import { ManageSettingsPage } from "./manage-settings";
import { ManageUsersPage } from "./manage-users";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function requestBodies(fetchMock: ReturnType<typeof vi.fn>, method: string, path: string) {
  return fetchMock.mock.calls
    .filter(([input, init]) => (init?.method ?? "GET") === method && new URL(String(input), "http://localhost").pathname === path)
    .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
}

describe("ManageUsersPage CSV import", () => {
  it("checks the file first, then imports it only after every row is ok and shows the initial password once", async () => {
    window.history.replaceState({}, "", "/manage/users?dialog=upload");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/api/users" && !init?.method) return jsonResponse({ users: [] });
      if (path === "/api/roles") return jsonResponse({ roles: [] });
      if (path === "/api/organizations") return jsonResponse({ organizations: [] });
      if (path === "/api/users/import") {
        const body = JSON.parse(String(init?.body)) as { confirm: boolean };
        if (!body.confirm) return jsonResponse({ rows: [{ line: 2, status: "ok", errors: [] }], importedCount: 0, uploadRecordId: null });
        return jsonResponse({
          rows: [{ line: 2, status: "ok", errors: [], initialPassword: "example-initial-password" }],
          importedCount: 1,
          uploadRecordId: "upload-1",
        });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<ManageUsersPage />);
    const file = new File(["name,email,role,organization\n架空太郎,staff@example.com,職員,"], "users.csv", { type: "text/csv" });

    fireEvent.change(await screen.findByLabelText("CSV ファイル"), { target: { files: [file] } });
    const upload = await screen.findByRole("button", { name: "アップロード" });
    await waitFor(() => expect(upload.hasAttribute("disabled")).toBe(false));
    fireEvent.click(upload);

    expect(await screen.findByText("example-initial-password")).toBeTruthy();
    expect(requestBodies(fetchMock, "POST", "/api/users/import").map((body) => body.confirm)).toEqual([false, true]);
  });
});

describe("ManageOrganizationsPage CSV import", () => {
  it.each([
    { group: "affiliation", title: "所属組織のアップロード" },
    { group: "client", title: "顧問先のアップロード" },
  ])("opens the $group upload dialog titled $title", async ({ group, title }) => {
    window.history.replaceState({}, "", `/manage/organizations?group=${group}&dialog=upload`);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (path === "/api/organizations") return jsonResponse({ organizations: [] });
        if (path === "/api/clients") return jsonResponse({ clients: [] });
        return jsonResponse({ error: "not found" }, 404);
      }),
    );
    render(<ManageOrganizationsPage />);

    expect(await screen.findByRole("dialog", { name: title })).toBeTruthy();
    expect(screen.getByRole("button", { name: "アップロード" }).hasAttribute("disabled")).toBe(true);
  });
});

describe("ManageSettingsPage", () => {
  it("loads the tenant settings and saves all three values", async () => {
    window.history.replaceState({}, "", "/manage/settings");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/api/tenant/settings" && init?.method === "PUT")
        return jsonResponse({ officeName: "架空事務所株式会社", notificationEmail: "office@example.com", consultationAutoAnswer: "unset" });
      if (path === "/api/tenant/settings") return jsonResponse({ officeName: "架空事務所株式会社", notificationEmail: null, consultationAutoAnswer: "unset" });
      return jsonResponse({ error: "not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<ManageSettingsPage />);

    expect(((await screen.findByLabelText("事務所名")) as HTMLInputElement).value).toBe("架空事務所株式会社");
    fireEvent.change(screen.getByLabelText("通知先メールアドレス"), { target: { value: "office@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(requestBodies(fetchMock, "PUT", "/api/tenant/settings")).toEqual([
        { officeName: "架空事務所株式会社", notificationEmail: "office@example.com", consultationAutoAnswer: "unset" },
      ]),
    );
  });
});
