import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./app";

const originalLocation = window.location;
beforeEach(() => {
  vi.stubEnv("VITE_WEB_SCREENS_ENABLED", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
});

function open(path: string, principal: unknown = { role: null, kind: "client", clientId: "own-client", operations: [] }) {
  const replace = vi.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { pathname: path, search: "", href: `http://localhost${path}`, origin: "http://localhost", replace },
  });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    let body: unknown;
    if (url.pathname === "/api/auth/login") body = { user: { role: null, kind: "client" } };
    else if (url.pathname === "/api/me") body = principal;
    else if (url.pathname === "/api/consultations")
      body = { consultations: [{ id: "c1", subject: "相談の件名", question: "質問", status: "needs_review" }], total: 1 };
    else if (url.pathname === "/api/consultations/c1")
      body = { consultation: { id: "c1", clientId: "own-client", subject: "相談の詳細", question: "質問", status: "needs_review", answer: null } };
    else if (url.pathname === "/api/employees")
      body = { employees: [{ id: "e1", displayName: "担当従業員", hiredOn: "2026-01-01", leftOn: null, employmentType: "正社員" }], total: 1 };
    else if (url.pathname === "/api/procedures")
      body = {
        procedures: [{ id: "p1", clientId: "own-client", employeeName: "手続きの従業員", kind: "employment_insurance_acquisition", status: "drafted" }],
        total: 1,
      };
    else if (url.pathname === "/api/procedures/p1")
      body = {
        procedureCase: {
          id: "p1",
          clientId: "own-client",
          clientName: "顧問先",
          employeeName: "詳細の従業員",
          kind: "social_insurance_acquisition",
          status: "collecting_info",
          eventDate: "2026-01-01",
        },
        deadlineRule: null,
        information: [],
      };
    else if (url.pathname === "/api/notice") body = { purpose: "目的", retention: "期間", scope: "範囲", noticeVersion: "v1" };
    else return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  return { replace, fetchMock };
}

describe("client contact portal routing", () => {
  it("sends a client contact from login to the portal", async () => {
    const { replace } = open("/login");
    fireEvent.change(await screen.findByLabelText("メールアドレス"), { target: { value: "contact@example.com" } });
    fireEvent.change(screen.getByLabelText("パスワード"), { target: { value: "password" } });
    fireEvent.click(screen.getByRole("button", { name: "ログイン" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    cleanup();
    const root = open("/");
    await waitFor(() => expect(root.replace).toHaveBeenCalledWith("/portal/consultations"));
  });
  it.each([
    [{ role: null, kind: "office", operations: [{ operation: "consultation-view", visibility: "tenant" }] }, "/admin/consultations"],
    [{ role: "SuperAdmin", kind: "office", operations: [] }, "/manage/tenants"],
  ])("keeps the existing root destination for office and SuperAdmin sessions", async (principal, destination) => {
    const { replace } = open("/", principal);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(destination));
  });
  it("opens the portal after login redirects to the root", async () => {
    const { replace } = open("/");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/portal/consultations"));
  });
  it.each([
    ["/portal/consultations", "相談の件名", "/api/consultations?clientId=own-client&limit=50&offset=0"],
    ["/portal/consultations/c1", "相談の詳細", "/api/consultations/c1"],
    ["/portal/employees", "担当従業員", "/api/employees?clientId=own-client&limit=50&offset=0"],
    ["/portal/procedures", "手続きの従業員", "/api/procedures?clientId=own-client&limit=50&offset=0"],
    ["/portal/procedures/p1", "詳細の従業員", "/api/procedures/p1"],
  ])("opens %s and displays its own client data", async (path, text, endpoint) => {
    const { fetchMock } = open(path);
    expect((await screen.findAllByText((content) => content.includes(text), {}, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith(endpoint, expect.anything());
  });
});
