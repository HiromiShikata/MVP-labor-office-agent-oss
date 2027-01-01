import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProcedureListPage } from "./procedure-list";

describe("Procedure list bulk approval", () => {
  it("fetches the list again and clears the selection after the approval succeeds", async () => {
    let approved = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/procedures/bulk-approve" && init?.method === "POST") {
        approved = true;
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
      }
      const found = pathname === "/api/procedures";
      const body = found
        ? {
            procedures: [
              {
                id: "procedure-1",
                clientId: "client-1",
                employeeId: "employee-1",
                employeeName: "架空 太郎",
                clientName: "架空事務所株式会社",
                dueOn: "2027-02-10",
                kind: "employment_insurance_acquisition",
                status: approved ? "submission_waiting" : "drafted",
                eventDate: "2027-01-15",
                createdAt: "2027-01-15",
              },
            ],
            total: 1,
          }
        : { error: "not found" };
      return new Response(JSON.stringify(body), { status: found ? 200 : 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/procedures");
    render(<ProcedureListPage />);

    fireEvent.click(await screen.findByRole("checkbox"));
    expect(screen.getByText("1 件選択中")).toBeTruthy();
    fireEvent.click(screen.getByText("一括承認"));

    await waitFor(() => expect(screen.getByTestId("row").textContent).toContain("承認済み・送信待ち"));
    expect(screen.getByText("0 件選択中")).toBeTruthy();
  });

  it("shows each procedure and its reason when the API returns a not-drafted result", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/procedures/bulk-approve" && init?.method === "POST") {
        return new Response(JSON.stringify({ results: [{ procedureCaseId: "procedure-1", error: "not_drafted" }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      const found = pathname === "/api/procedures";
      const body = found
        ? {
            procedures: [
              {
                id: "procedure-1",
                clientId: "client-1",
                employeeId: "employee-1",
                employeeName: "架空 太郎",
                clientName: "架空事務所株式会社",
                dueOn: "2027-02-10",
                kind: "employment_insurance_acquisition",
                status: "collecting_info",
                eventDate: "2027-01-15",
                createdAt: "2027-01-15",
              },
            ],
            total: 1,
          }
        : { error: "not found" };
      return new Response(JSON.stringify(body), { status: found ? 200 : 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/procedures");
    render(<ProcedureListPage />);

    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByText("一括承認"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("雇用保険 資格取得届");
    expect(alert.textContent).toContain("情報待ち");
  });

  it("shows each procedure that failed when the API returns a partial-failure response with status 500", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/procedures/bulk-approve" && init?.method === "POST") {
        return new Response(JSON.stringify({ error: "bulk_approve_partial_failure", results: [{ procedureCaseId: "procedure-1", error: "failed" }] }), {
          status: 500,
          headers: { "content-type": "application/json" },
        });
      }
      const found = pathname === "/api/procedures";
      const body = found
        ? {
            procedures: [
              {
                id: "procedure-1",
                clientId: "client-1",
                employeeId: "employee-1",
                employeeName: "架空 太郎",
                clientName: "架空事務所株式会社",
                dueOn: "2027-02-10",
                kind: "employment_insurance_acquisition",
                status: "collecting_info",
                eventDate: "2027-01-15",
                createdAt: "2027-01-15",
              },
            ],
            total: 1,
          }
        : { error: "not found" };
      return new Response(JSON.stringify(body), { status: found ? 200 : 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/procedures");
    render(<ProcedureListPage />);

    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByText("一括承認"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("雇用保険 資格取得届");
    expect(alert.textContent).not.toContain("手続きの承認に失敗しました");
  });

  it("shows the Japanese kind name and reason for a failed social insurance acquisition", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/procedures/bulk-approve" && init?.method === "POST") {
        return new Response(JSON.stringify({ results: [{ procedureCaseId: "procedure-2", error: "not_drafted" }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      const found = pathname === "/api/procedures";
      const body = found
        ? {
            procedures: [
              {
                id: "procedure-2",
                clientId: "client-1",
                employeeId: "employee-2",
                employeeName: "架空 花子",
                clientName: "架空事務所株式会社",
                dueOn: "2027-02-10",
                kind: "social_insurance_acquisition",
                status: "collecting_info",
                eventDate: "2027-01-15",
                createdAt: "2027-01-15",
              },
            ],
            total: 1,
          }
        : { error: "not found" };
      return new Response(JSON.stringify(body), { status: found ? 200 : 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/procedures");
    render(<ProcedureListPage />);

    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByText("一括承認"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("健康保険・厚生年金 資格取得届");
    expect(alert.textContent).toContain("情報待ち");
    expect(alert.textContent).not.toContain("social_insurance_acquisition");
  });
});
