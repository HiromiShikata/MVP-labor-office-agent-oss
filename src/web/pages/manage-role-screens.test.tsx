import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoleOperation, RoleOperationGrant, RoleOperationVisibility } from "../../domain/role/role-operation";
import { SessionContext } from "../session/permissions";
import { ManageOrganizationAccessPage } from "./manage-organization-access";
import { ManageOrganizationsPage } from "./manage-organizations";
import { ManageRolesPage } from "./manage-roles";
import { ManageUsersPage } from "./manage-users";

afterEach(() => {
  vi.unstubAllGlobals();
});

const grant = (operation: RoleOperation, visibility: RoleOperationVisibility = "tenant"): RoleOperationGrant => ({ operation, visibility });
const viewable = (operation: RoleOperation) => grant(operation, "viewable-organizations");

const user = { id: "u1", name: "Staff", email: "staff@example.com", fixedRole: null, roleIds: [], clientIds: [] };
const plainRole = { id: "r1", name: "Viewer role", scopes: [], operations: [viewable("consultation-view")] };

type Reply = { status?: number; body: unknown };

function serve(path: string, routes: Record<string, Reply>) {
  window.history.replaceState({}, "", path);
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const pathname = new URL(String(input), "http://localhost").pathname;
    const reply = routes[`${init?.method ?? "GET"} ${pathname}`];
    return new Response(JSON.stringify(reply?.body ?? { error: "not found" }), { status: reply ? (reply.status ?? 200) : 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const renderAs = (operations: RoleOperationGrant[], page: React.ReactElement) =>
  render(<SessionContext.Provider value={{ role: null, operations }}>{page}</SessionContext.Provider>);

const userRoutes: Record<string, Reply> = {
  "GET /api/users": { body: { users: [user] } },
  "GET /api/roles": { body: { roles: [plainRole] } },
  "GET /api/organizations": { body: { organizations: [] } },
  "GET /api/users/assignable-clients": { body: { clients: [{ id: "client-1", name: "Alpha" }] } },
};

describe("user management actions", () => {
  it.each([
    ["tenant user-manage", [grant("user-manage")], true, true, true],
    ["viewable user-manage", [viewable("user-manage")], false, false, true],
    ["role-manage", [grant("role-manage")], false, false, true],
  ])("shows issue, upload and access actions for %s", async (_name, operations, issue, upload, access) => {
    serve("/manage/users", userRoutes);
    renderAs(operations, <ManageUsersPage />);
    await screen.findByText("staff@example.com");
    expect(screen.queryByRole("button", { name: "アカウントを発行" }) !== null).toBe(issue);
    expect(screen.queryByRole("button", { name: "ユーザー情報のアップロード" }) !== null).toBe(upload);
    expect(screen.queryByRole("button", { name: "Staff の権限を変更" }) !== null).toBe(access);
  });

  it("loads no user list for organization-manage, whose API refuses GET /api/users", () => {
    const fetchMock = serve("/manage/users", userRoutes);
    renderAs([grant("organization-manage")], <ManageUsersPage />);
    expect(screen.queryByText("staff@example.com")).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/api/users"))).toBe(false);
  });

  it.each([
    ["tenant user-manage", [grant("user-manage"), viewable("consultation-view")], false, true],
    ["viewable user-manage", [viewable("user-manage")], false, true],
    ["role-manage", [grant("role-manage"), viewable("consultation-view")], true, false],
  ])("offers only the permitted roles and assigned clients in the access dialog for %s", async (_name, operations, roles, clients) => {
    const fetchMock = serve("/manage/users", {
      ...userRoutes,
      "PUT /api/users/u1/roles": { body: { roleIds: ["r1"] } },
      "PUT /api/users/u1/clients": { body: { clientIds: ["client-1"] } },
    });
    renderAs(operations, <ManageUsersPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Staff の権限を変更" }));
    if (clients) await screen.findByRole("checkbox", { name: "Alpha" });
    if (roles) await screen.findByRole("checkbox", { name: /Viewer role/ });
    expect(screen.queryByRole("checkbox", { name: /Viewer role/ }) !== null).toBe(roles);
    expect(screen.queryByRole("checkbox", { name: "Alpha" }) !== null).toBe(clients);
    for (const checkbox of screen.getAllByRole("checkbox")) fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const written = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([input, init]) => [String(input), JSON.parse(String(init?.body))]);
    expect(written).toEqual([
      ...(roles ? [["/api/users/u1/roles", { roleIds: ["r1"] }]] : []),
      ...(clients ? [["/api/users/u1/clients", { clientIds: ["client-1"] }]] : []),
    ]);
  });

  it.each([
    [403, "client_not_granted", "自分が担当しない顧問先は指定できません"],
    [403, "scope_not_granted", "自分が持たない操作や範囲は指定できません"],
  ])("shows the access save error %s %s in Japanese", async (status, error, message) => {
    serve("/manage/users", { ...userRoutes, "PUT /api/users/u1/clients": { status, body: { error } } });
    renderAs([viewable("user-manage")], <ManageUsersPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Staff の権限を変更" }));
    fireEvent.click(await screen.findByRole("button", { name: "保存" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText(error)).toBeNull();
  });
});

const heldRole = { id: "r-held", name: "Held", scopes: [], operations: [viewable("user-manage")] };
const unheldRole = { id: "r-unheld", name: "Unheld", scopes: [], operations: [grant("user-manage")] };

describe("role management actions", () => {
  it.each([
    ["tenant role-manage", [grant("role-manage")], true],
    ["viewable role-manage", [viewable("role-manage")], false],
  ])("shows create for %s: %#", async (_name, operations, visible) => {
    serve("/manage/roles", { "GET /api/roles": { body: { roles: [] } } });
    renderAs(operations, <ManageRolesPage />);
    await screen.findByRole("heading", { level: 1, name: "ロールと権限" });
    expect(screen.queryByRole("button", { name: "ロールを作成" }) !== null).toBe(visible);
  });

  it("offers edit and delete only for roles within the actor's operations and visibilities", async () => {
    serve("/manage/roles", { "GET /api/roles": { body: { roles: [heldRole, unheldRole] } } });
    renderAs([grant("role-manage"), viewable("user-manage")], <ManageRolesPage />);
    expect(await screen.findByRole("button", { name: "Held を編集" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Held を削除" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Unheld を編集" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Unheld を削除" })).toBeNull();
  });

  it.each([
    ["create", "ロールを作成"],
    ["edit", "Held を編集"],
  ])("offers only held operations and visibilities in the %s dialog", async (_name, opener) => {
    serve("/manage/roles", { "GET /api/roles": { body: { roles: [heldRole] } } });
    renderAs([grant("role-manage"), viewable("user-manage")], <ManageRolesPage />);
    fireEvent.click(await screen.findByRole("button", { name: opener }));
    const select = (label: string) => screen.getByLabelText(label) as unknown as HTMLSelectElement;
    const enabled = (label: string) =>
      select(label).disabled ? [] : [...select(label).options].filter((option) => option.value !== "" && !option.disabled).map((option) => option.value);
    expect(enabled("ユーザーの管理")).toEqual(["viewable-organizations"]);
    expect(enabled("ロールの管理")).toEqual(["viewable-organizations", "tenant"]);
    expect(enabled("組織の管理")).toEqual([]);
    expect(enabled("データのアップロード")).toEqual([]);
  });

  it.each([
    [409, "role_name_taken", "同じ名前のロールがあります"],
    [403, "scope_not_granted", "自分が持たない操作や範囲は指定できません"],
  ])("shows the create error %s %s in Japanese", async (status, error, message) => {
    serve("/manage/roles", { "GET /api/roles": { body: { roles: [] } }, "POST /api/roles": { status, body: { error } } });
    renderAs([grant("role-manage")], <ManageRolesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "ロールを作成" }));
    fireEvent.change(screen.getByLabelText("ロール名"), { target: { value: "New role" } });
    fireEvent.change(screen.getByLabelText("ロールの管理"), { target: { value: "tenant" } });
    fireEvent.click(screen.getByRole("button", { name: "作成" }));
    expect(await screen.findByText(message)).toBeTruthy();
  });
});

const organizationRoutes: Record<string, Reply> = {
  "GET /api/organizations": { body: { organizations: [] } },
  "GET /api/organizations/client-options": { body: { clients: [] } },
};

describe("organization management actions", () => {
  it.each([
    ["tenant organization-manage", [grant("organization-manage")], true, true],
    ["viewable organization-manage", [viewable("organization-manage")], false, false],
    ["tenant data-upload", [grant("data-upload")], false, false],
    ["viewable data-upload", [viewable("data-upload")], false, false],
  ])("shows create and upload for %s", async (_name, operations, create, upload) => {
    serve("/manage/organizations", organizationRoutes);
    renderAs(operations, <ManageOrganizationsPage />);
    await screen.findByRole("heading", { level: 1, name: "組織管理" });
    expect(screen.queryByRole("button", { name: "所属組織を作成" }) !== null).toBe(create);
    expect(screen.queryByRole("button", { name: "組織情報のアップロード" }) !== null).toBe(upload);
  });

  it("shows the server's organization creation error in Japanese", async () => {
    serve("/manage/organizations", { ...organizationRoutes, "POST /api/organizations": { status: 403, body: { error: "forbidden" } } });
    renderAs([grant("organization-manage")], <ManageOrganizationsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "所属組織を作成" }));
    fireEvent.change(screen.getByLabelText("部署名"), { target: { value: "Sales" } });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));
    expect(await screen.findByText("この操作は許可されていません")).toBeTruthy();
  });

  it("shows the organization access save error in Japanese", async () => {
    serve("/manage/organization-access?user=u1", {
      "GET /api/users": { body: { users: [user] } },
      "GET /api/organizations": {
        body: { organizations: [{ id: "o1", kind: "department", name: "Sales", clientId: null, memberUserIds: [], viewerUserIds: [] }] },
      },
      "PUT /api/users/u1/organization-views": { status: 403, body: { error: "organization_not_assigned" } },
    });
    renderAs([viewable("user-manage")], <ManageOrganizationAccessPage />);
    fireEvent.change(await screen.findByLabelText("組織"), { target: { value: "o1" } });
    fireEvent.click(screen.getByRole("button", { name: "組織を追加" }));
    expect(await screen.findByText("自分が管理できない組織は指定できません")).toBeTruthy();
  });
});

describe("organization CSV upload flow", () => {
  const openUpload = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "組織情報のアップロード" }));
    const file = new File(["kind,name\ndepartment,Sales"], "organizations.csv", { type: "text/csv" });
    fireEvent.change(await screen.findByLabelText("CSV ファイル"), { target: { files: [file] } });
  };

  it("chooses a file, submits it and shows the imported result", async () => {
    window.history.replaceState({}, "", "/manage/organizations");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/organizations/import") {
        const { confirm } = JSON.parse(String(init?.body)) as { confirm: boolean };
        return new Response(JSON.stringify({ rows: [{ line: 2, status: "ok", errors: [] }], importedCount: confirm ? 1 : 0, uploadRecordId: null }));
      }
      return new Response(JSON.stringify({ organizations: [], clients: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderAs([grant("organization-manage")], <ManageOrganizationsPage />);
    await openUpload();
    const submit = await screen.findByRole("button", { name: "アップロード" });
    await waitFor(() => expect(submit.hasAttribute("disabled")).toBe(false));
    fireEvent.click(submit);
    expect(await screen.findByRole("button", { name: "閉じる" })).toBeTruthy();
    expect(screen.getByText("2 行目")).toBeTruthy();
    expect(screen.getByText("OK")).toBeTruthy();
    const confirms = fetchMock.mock.calls
      .filter(([input]) => String(input) === "/api/organizations/import")
      .map(([, init]) => JSON.parse(String(init?.body)).confirm);
    expect(confirms).toEqual([false, true]);
  });

  it.each([
    [400, "invalid_header", [], "CSV の見出しが正しくありません"],
    [422, "rows_invalid", [{ line: 2, status: "error", errors: [] }], "誤りのある行があります。修正してから取り込んでください"],
  ])("shows the error for a file rejected with %s %s", async (status, error, rows, message) => {
    serve("/manage/organizations", { "POST /api/organizations/import": { status, body: { error, rows } } });
    renderAs([grant("organization-manage")], <ManageOrganizationsPage />);
    await openUpload();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("button", { name: "アップロード" }).hasAttribute("disabled")).toBe(true);
  });
});
