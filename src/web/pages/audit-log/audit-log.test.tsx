import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAuditEvents } from "./adapter/repository/fetch-audit-events";
import { parseAuditLogOffset } from "./domain/types";
import { AuditLogPage } from "./index";

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const event = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  tenantId: "sample-office",
  actorUserId: "sample-owner",
  action: "POST /api/roles",
  targetPath: "/api/roles",
  status: 201,
  occurredAt: "2027-01-01T03:12:00Z",
  ...overrides,
});

const stubFetch = (handler: (url: string) => Response | Promise<Response>) => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => handler(String(input)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("fetchAuditEvents", () => {
  it("requests the tenant audit events with limit and offset", async () => {
    const fetchMock = stubFetch(() => jsonResponse({ events: [] }));
    await expect(fetchAuditEvents(50, 100)).resolves.toEqual({ events: [] });
    expect(fetchMock).toHaveBeenCalledWith("/api/audit-events?limit=50&offset=100", {});
  });

  it("rejects a non-2xx response instead of returning an empty list", async () => {
    stubFetch(() => jsonResponse({ error: "forbidden" }, 403));
    await expect(fetchAuditEvents(50, 0)).rejects.toThrow("Request failed: 403");
  });

  it("rejects a body without an events array", async () => {
    stubFetch(() => jsonResponse({ unexpected: true }));
    await expect(fetchAuditEvents(50, 0)).rejects.toThrow("Invalid audit event response");
  });
});

describe("parseAuditLogOffset", () => {
  it("accepts non-negative integers and falls back to 0 otherwise", () => {
    expect(parseAuditLogOffset("50")).toBe(50);
    expect(parseAuditLogOffset(null)).toBe(0);
    expect(parseAuditLogOffset("-1")).toBe(0);
    expect(parseAuditLogOffset("abc")).toBe(0);
  });
});

describe("AuditLogPage", () => {
  it("shows the loading state before the response arrives", async () => {
    stubFetch(() => new Promise<Response>(() => undefined));
    render(<AuditLogPage canView />);
    expect(screen.getByTestId("loading-state")).toBeTruthy();
  });

  it("lists events newest first in JST and shows success and failure results", async () => {
    stubFetch(() =>
      jsonResponse({
        events: [
          event("audit-2", { action: "tenant.data.export", targetPath: "/api/tenant/data-export", status: 200, occurredAt: "2026-12-31T16:40:00Z" }),
          event("audit-1", { status: 403, occurredAt: "2026-12-30T15:05:00Z" }),
        ],
      }),
    );
    render(<AuditLogPage canView />);
    const list = await screen.findByRole("list", { name: "監査ログ" });
    const rows = within(list)
      .getAllByRole("listitem")
      .filter((row) => row.getAttribute("aria-hidden") !== "true");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("2027/01/01 01:40");
    expect(rows[0].textContent).toContain("データを取り出す");
    expect(rows[0].textContent).toContain("成功（200）");
    expect(rows[1].textContent).toContain("失敗（403）");
  });

  it("shows the empty state when the tenant has no audit events", async () => {
    stubFetch(() => jsonResponse({ events: [] }));
    render(<AuditLogPage canView />);
    expect(await screen.findByTestId("empty-state")).toBeTruthy();
  });

  it("shows an error and no rows when the API fails, and does not show it as success", async () => {
    stubFetch(() => jsonResponse({ error: "tenant_required" }, 403));
    render(<AuditLogPage canView />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "監査ログ" })).toBeNull();
    expect(screen.queryByText("監査ログはまだありません")).toBeNull();
  });

  it("does not request anything and shows only the permission message when the user cannot view the log", async () => {
    const fetchMock = stubFetch(() => jsonResponse({ events: [event("audit-1")] }));
    render(<AuditLogPage canView={false} />);
    expect(screen.getByText("この画面は Owner だけが見られます")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "監査ログ" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("starts from the offset in the URL and moves between pages by reflecting the offset in the URL", async () => {
    window.history.replaceState({}, "", "/admin/audit-log?offset=50");
    const events = Array.from({ length: 50 }, (_, index) => event(`audit-${index}`));
    const fetchMock = stubFetch(() => jsonResponse({ events }));
    render(<AuditLogPage canView />);
    await screen.findByRole("list", { name: "監査ログ" });
    expect(fetchMock).toHaveBeenLastCalledWith("/api/audit-events?limit=50&offset=50", {});
    expect(screen.getByText("51 件目から 100 件目")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "前へ" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/audit-events?limit=50&offset=0", {}));
    expect(new URL(window.location.href).searchParams.get("offset")).toBe("0");
  });

  it("disables next page when fewer events than the page size are returned", async () => {
    stubFetch(() => jsonResponse({ events: [event("audit-1")] }));
    render(<AuditLogPage canView />);
    await screen.findByRole("list", { name: "監査ログ" });
    expect((screen.getByRole("button", { name: "次へ" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "前へ" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
