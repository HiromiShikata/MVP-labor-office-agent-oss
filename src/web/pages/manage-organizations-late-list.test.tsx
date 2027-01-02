import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ManageOrganizationsPage } from "./manage-organizations";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps a created department visible when the initial organization list arrives later", async () => {
  window.history.replaceState({}, "", "/manage/organizations");
  let resolveList: (response: Response) => void = () => {};
  const listResponse = new Promise<Response>((resolve) => {
    resolveList = resolve;
  });
  const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  const departments: { id: string; kind: string; name: string; clientId: null; memberUserIds: string[]; viewerUserIds: string[] }[] = [];
  let firstListSnapshot: Response;
  let listRequests = 0;
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "http://localhost").pathname;
    if (path === "/api/organizations" && init?.method === "POST") {
      const organization = { id: "department-1", kind: "department", name: "総務部", clientId: null, memberUserIds: [], viewerUserIds: [] };
      departments.push(organization);
      return Promise.resolve(jsonResponse({ organization }));
    }
    if (path === "/api/organizations") {
      listRequests += 1;
      if (listRequests === 1) {
        firstListSnapshot = jsonResponse({ organizations: [...departments] });
        return listResponse;
      }
      return Promise.resolve(jsonResponse({ organizations: departments }));
    }
    if (path === "/api/organizations/client-options") return Promise.resolve(jsonResponse({ clients: [] }));
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<ManageOrganizationsPage />);

  fireEvent.click(screen.getByRole("button", { name: "所属組織を作成" }));
  const dialog = screen.getByRole("dialog", { name: "所属組織を作成" });
  fireEvent.change(within(dialog).getByLabelText("部署名"), { target: { value: "総務部" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "追加" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(
    fetchMock.mock.calls.some(([input, init]) => new URL(String(input), "http://localhost").pathname === "/api/organizations" && init?.method === "POST"),
  ).toBe(true);

  await act(async () => {
    resolveList(firstListSnapshot);
    await listResponse;
  });
  await waitFor(() => expect(screen.queryByText("読み込み中")).toBeNull());
  expect(screen.queryByText("総務部")).toBeTruthy();
});
