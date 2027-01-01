import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTenantDataExport, TenantDataExportError } from "./adapter/repository/fetch-tenant-data-export";
import { tenantExportFilename } from "./domain/types";
import { TenantExportPage } from "./index";

const stubFetch = (handler: () => Response | Promise<Response>) => {
  const fetchMock = vi.fn(async () => handler());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchTenantDataExport", () => {
  it("returns the downloaded body as a blob", async () => {
    const fetchMock = stubFetch(() => new Response('{"tenant":{}}', { status: 200, headers: { "content-disposition": "attachment" } }));
    const blob = await fetchTenantDataExport();
    expect(fetchMock).toHaveBeenCalledWith("/api/tenant/data-export");
    expect(await blob.text()).toBe('{"tenant":{}}');
  });

  it("throws an error carrying the HTTP status when the export is refused", async () => {
    stubFetch(() => new Response("{}", { status: 409 }));
    const error = await fetchTenantDataExport().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TenantDataExportError);
    expect((error as TenantDataExportError).status).toBe(409);
  });
});

describe("tenantExportFilename", () => {
  it("names the file with the UTC date", () => {
    expect(tenantExportFilename(new Date("2027-01-01T13:00:00Z"))).toBe("labor-office-agent-data-2027-01-01.json");
  });
});

describe("TenantExportPage", () => {
  it("shows only the permission message to a user who is not the Owner, with no export button and no request", () => {
    const fetchMock = stubFetch(() => new Response("{}"));
    render(<TenantExportPage canExport={false} />);
    expect(screen.getByText("この画面は Owner だけが見られます")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "データを取り出す" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("saves the exported file when the Owner exports and reports that the download started", async () => {
    const fetchMock = stubFetch(() => new Response('{"tenant":{}}', { status: 200 }));
    const createObjectURL = vi.fn(() => "blob:sample");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<TenantExportPage canExport />);
    fireEvent.click(screen.getByRole("button", { name: "データを取り出す" }));
    expect(await screen.findByText("ファイルの保存を始めました。ブラウザのダウンロードの場所を確かめてください")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/tenant/data-export");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    const anchor = clickSpy.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toMatch(/^labor-office-agent-data-\d{4}-\d{2}-\d{2}\.json$/);
    expect(anchor.href).toBe("blob:sample");
  });

  it("shows that the export is unavailable for a 409 response and does not show success", async () => {
    stubFetch(() => new Response("{}", { status: 409 }));
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<TenantExportPage canExport />);
    fireEvent.click(screen.getByRole("button", { name: "データを取り出す" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("データを取り出せません。契約が続いているか、契約終了から 90 日を過ぎています");
    expect(screen.queryByRole("status")).toBeNull();
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("shows a failure message for a server error and does not save a file", async () => {
    stubFetch(() => new Response("{}", { status: 500 }));
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<TenantExportPage canExport />);
    fireEvent.click(screen.getByRole("button", { name: "データを取り出す" }));
    expect(await screen.findByText("データを取り出せませんでした。時間をおいてから、もう一度お試しください")).toBeTruthy();
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("disables the button while the export is running", async () => {
    let finish: (response: Response) => void = () => undefined;
    stubFetch(() => new Promise<Response>((resolve) => (finish = resolve)));
    render(<TenantExportPage canExport />);
    fireEvent.click(screen.getByRole("button", { name: "データを取り出す" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "データを取り出す" }) as HTMLButtonElement).disabled).toBe(true));
    expect(screen.getByText("データを取り出しています")).toBeTruthy();
    finish(new Response("{}", { status: 404 }));
    expect(await screen.findByText("事務所が見つからないため、データを取り出せません")).toBeTruthy();
  });
});
