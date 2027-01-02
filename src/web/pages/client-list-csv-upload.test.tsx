import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RoleOperationGrant } from "../../domain/role/role-operation";
import { SessionContext } from "../session/permissions";
import { ClientListPage } from "./client-list";

const viewClients: RoleOperationGrant = { operation: "client-and-employee-register", visibility: "viewable-organizations" };
const uploadTenant: RoleOperationGrant = { operation: "client-and-employee-register", visibility: "tenant" };
const uploadViewable: RoleOperationGrant = { operation: "client-and-employee-register", visibility: "viewable-organizations" };

type ImportRow = { line: number; status: "ok" | "error"; errors: string[] };

function openClients(operations: RoleOperationGrant[], rows: ImportRow[] = []) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const pathname = new URL(String(input), "http://localhost").pathname;
    const isImport = pathname === "/api/clients/import" && init?.method === "POST";
    const found = isImport || pathname === "/api/clients";
    const body = isImport ? { rows } : found ? { clients: [], total: 0 } : { error: "not found" };
    return new Response(JSON.stringify(body), { status: found ? 200 : 404, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  window.history.pushState({}, "", "/admin/clients");
  const view = render(
    <SessionContext.Provider value={{ role: null, operations }}>
      <ClientListPage />
    </SessionContext.Provider>,
  );
  return { fetchMock, view };
}

async function chooseCsv(csv: string) {
  fireEvent.click(await screen.findByRole("button", { name: "顧問先情報のアップロード" }));
  const dialog = await screen.findByRole("dialog", { name: "顧問先のアップロード" });
  const file = new File([csv], "clients.csv", { type: "text/csv" });
  fireEvent.change(within(dialog).getByLabelText("CSV ファイル"), { target: { files: [file] } });
  return dialog;
}

function importBodies(fetchMock: ReturnType<typeof openClients>["fetchMock"]) {
  return fetchMock.mock.calls
    .filter(([input, init]) => String(input) === "/api/clients/import" && init?.method === "POST")
    .map(([, init]) => JSON.parse(String(init?.body)) as { csv: string; confirm: boolean });
}

function listRequestCount(fetchMock: ReturnType<typeof openClients>["fetchMock"]) {
  return fetchMock.mock.calls.filter(([input, init]) => new URL(String(input), "http://localhost").pathname === "/api/clients" && init?.method !== "POST")
    .length;
}

describe("Client list CSV upload", () => {
  it("offers the upload only to a user with tenant client-and-employee-register", async () => {
    const { view } = openClients([viewClients, uploadViewable]);
    await screen.findByRole("heading", { name: "顧問先" });
    expect(screen.queryByRole("button", { name: "顧問先情報のアップロード" })).toBeNull();
    view.unmount();

    openClients([viewClients, uploadTenant]);
    expect(await screen.findByRole("button", { name: "顧問先情報のアップロード" })).toBeTruthy();
  });

  it("checks the chosen CSV and shows each line error in Japanese", async () => {
    const codes = ["column_count_mismatch", "field_required", "field_too_long", "duplicate_name_in_file", "duplicate_client_name"];
    const { fetchMock } = openClients(
      [viewClients, uploadTenant],
      codes.map((code, index) => ({ line: index + 2, status: "error", errors: [code] })),
    );

    const dialog = await chooseCsv("name\nAlpha Foods");

    await within(dialog).findByText("2 行目");
    expect(importBodies(fetchMock)).toEqual([{ csv: "name\nAlpha Foods", confirm: false }]);
    const messages = codes.map((_, index) => {
      const row = within(dialog)
        .getByText(`${index + 2} 行目`)
        .closest("tr") as HTMLTableRowElement;
      return row.cells[2]?.textContent ?? "";
    });
    for (const message of messages) expect(message).toMatch(/[ぁ-んァ-ン一-龠]/);
    expect(new Set(messages).size).toBe(codes.length);
    for (const code of codes) expect(dialog.textContent).not.toContain(code);
  });

  it("imports the checked CSV and fetches the client list again", async () => {
    const { fetchMock } = openClients([viewClients, uploadTenant], [{ line: 2, status: "ok", errors: [] }]);

    const dialog = await chooseCsv("name\nAlpha Foods");
    await within(dialog).findByText("2 行目");
    const listRequestsBeforeImport = listRequestCount(fetchMock);
    fireEvent.click(within(dialog).getByRole("button", { name: "アップロード" }));

    await waitFor(() => expect(listRequestCount(fetchMock)).toBeGreaterThan(listRequestsBeforeImport));
    expect(importBodies(fetchMock)).toEqual([
      { csv: "name\nAlpha Foods", confirm: false },
      { csv: "name\nAlpha Foods", confirm: true },
    ]);
  });
});
