import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PortalEmployeePage } from "./index";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("PortalEmployeePage consent gate", () => {
  it("blocks employee registration without consent and submits after consent", async () => {
    const employees = [{ id: "employee-1", displayName: "架空花子", hiredOn: "2026-04-01", leftOn: null, employmentType: "正社員" }];
    const notice = {
      purpose: "利用目的は、労務相談への回答案と入退社等の手続き案の作成、期限の管理、回答の品質の確認です。",
      answerReview: "回答案は AI が作り、社会保険労務士が内容を確かめてから返信します。",
      processing: "入力した内容は Cloudflare Workers AI で処理され、AI の学習には使われません。",
      retention: "必要な期間だけ保存し、不要となったデータは削除します。",
      consent: "個人データを入力して送信する前に、内容を確認し同意してください。",
      noticeVersion: "v4",
    };
    let employeeEventCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new URL(String(input), "http://localhost");
      if (request.pathname === "/api/me") return jsonResponse({ role: "client", clientId: "client-1" });
      if (request.pathname === "/api/employees") return jsonResponse({ employees, total: employees.length });
      if (request.pathname === "/api/notice") return jsonResponse(notice);
      if (request.pathname === "/api/consents") return jsonResponse({ consent: { id: "consent-1" } }, 201);
      if (request.pathname === "/api/employee-events" && init?.method === "POST") {
        employeeEventCalls += 1;
        return employeeEventCalls === 1 ? jsonResponse({ error: "consent_required" }, 403) : jsonResponse({ status: "collecting_info", questions: [] });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<PortalEmployeePage />);
    await screen.findByText("架空花子");
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    fireEvent.change(screen.getByRole("textbox", { name: "氏名" }), { target: { value: "架空 太郎" } });
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));

    expect(await screen.findByText(notice.purpose)).toBeTruthy();
    expect(screen.getByText(notice.answerReview)).toBeTruthy();
    expect(screen.getByText(notice.processing)).toBeTruthy();
    expect(screen.getByText(notice.retention)).toBeTruthy();
    expect(screen.getByText(notice.consent)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    expect(screen.getByText("利用目的を確認してから送信してください")).toBeTruthy();
    expect(employeeEventCalls).toBe(1);

    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    await waitFor(() => expect(employeeEventCalls).toBe(2));
  });
});
