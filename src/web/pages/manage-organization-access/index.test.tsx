import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManageOrganizationAccessPage } from ".";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ManageOrganizationAccessPage", () => {
  it("includes the first organization when a second one is added before the first save finishes", async () => {
    let resolveFirstSave!: (response: Response) => void;
    const firstSave = new Promise<Response>((resolve) => {
      resolveFirstSave = resolve;
    });
    const requestBodies: string[][] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/users") return new Response(JSON.stringify({ users: [{ id: "user-1", name: "利用者", email: "user@example.com" }] }));
      if (url.pathname === "/api/organizations")
        return new Response(
          JSON.stringify({
            organizations: [
              { id: "org-1", kind: "department", name: "総務", clientId: null, memberUserIds: [], viewerUserIds: [] },
              { id: "org-2", kind: "client", name: "顧問先", clientId: "client-1", memberUserIds: [], viewerUserIds: [] },
            ],
          }),
        );
      if (url.pathname === "/api/users/user-1/organization-views" && init?.method === "PUT") {
        requestBodies.push(JSON.parse(String(init.body)).organizationIds);
        return requestBodies.length === 1 ? firstSave : new Response(JSON.stringify({}));
      }
      return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState({}, "", "/manage/organization-access?user=user-1");
    render(<ManageOrganizationAccessPage />);

    const select = await screen.findByLabelText("組織");
    fireEvent.change(select, { target: { value: "org-1" } });
    fireEvent.click(screen.getByRole("button", { name: "組織を追加" }));
    fireEvent.change(select, { target: { value: "org-2" } });
    fireEvent.click(screen.getByRole("button", { name: "組織を追加" }));

    await waitFor(() => expect(requestBodies).toHaveLength(2));
    expect(requestBodies[1]).toEqual(["org-1", "org-2"]);
    await act(async () => {
      resolveFirstSave(new Response(JSON.stringify({})));
    });
    const rows = screen.getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(rows.some((text) => text.includes("総務"))).toBe(true);
    expect(rows.some((text) => text.includes("顧問先"))).toBe(true);
  });

  it("removes the organization from the list again when the save fails", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/users") return new Response(JSON.stringify({ users: [{ id: "user-1", name: "利用者", email: "user@example.com" }] }));
      if (url.pathname === "/api/organizations")
        return new Response(
          JSON.stringify({
            organizations: [{ id: "org-1", kind: "department", name: "総務", clientId: null, memberUserIds: [], viewerUserIds: [] }],
          }),
        );
      if (url.pathname === "/api/users/user-1/organization-views" && init?.method === "PUT")
        return new Response(JSON.stringify({ error: "internal" }), { status: 500 });
      return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState({}, "", "/manage/organization-access?user=user-1");
    render(<ManageOrganizationAccessPage />);

    fireEvent.change(await screen.findByLabelText("組織"), { target: { value: "org-1" } });
    fireEvent.click(screen.getByRole("button", { name: "組織を追加" }));

    expect((await screen.findByRole("alert")).textContent).toContain("閲覧できる組織を保存できません");
    const rows = screen.queryAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(rows.some((text) => text.includes("総務"))).toBe(false);
  });
});
