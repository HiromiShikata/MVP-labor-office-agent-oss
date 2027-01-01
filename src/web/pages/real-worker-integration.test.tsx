import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "../layout/AppShell";
import { ClientListPage } from "./client-list";
import { ConsultationDetailPage } from "./consultation-detail";
import { ConsultationListPage } from "./consultation-list";
import { EvidenceListPage } from "./evidence-list";
import { GrantCandidateListPage } from "./grant-candidate-list";
import { PortalConsultationPage } from "./portal-consultation";
import { PortalEmployeePage } from "./portal-employee";
import { PortalProcedurePage } from "./portal-procedure";
import { ProcedureListPage } from "./procedure-list";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function fetchRouter(routes: Record<string, Response | (() => Response | Promise<Response>)>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const route = routes[`${init?.method ?? "GET"} ${url.pathname}${url.search}`] ?? routes[`${init?.method ?? "GET"} ${url.pathname}`];
    return route ? (typeof route === "function" ? route() : route) : response({ error: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const consultation = {
  id: "consultation-1",
  clientId: "client-1",
  clientName: "Alpha",
  subject: "Leave",
  question: "How many days?",
  status: "needs_review",
  reasons: ["low_confidence"],
  disposition: "needs_review",
  createdAt: "2026-12-20T00:00:00Z",
};
const procedure = {
  id: "procedure-1",
  clientId: "client-1",
  employeeId: "employee-1",
  employeeName: "Aiko Sato",
  kind: "paid_leave",
  status: "drafted",
  progress: { completed: 1, total: 3 },
};

describe("screens with the real Worker response contract", () => {
  it("uses the office list contract and carries clientId to consultation and procedure details", async () => {
    const fetchMock = fetchRouter({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": response({ consultations: [consultation], total: 1 }),
      "GET /api/procedures?limit=50&offset=0": response({ procedures: [procedure], total: 1 }),
    });
    render(<ConsultationListPage />);
    expect(await screen.findByText("Leave")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Leave" }).getAttribute("href")).toBe("/admin/consultations/consultation-1?clientId=client-1");
    render(<ProcedureListPage />);
    expect(await screen.findByText("Aiko Sato")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Aiko Sato/ }).getAttribute("href")).toBe("/admin/procedures/procedure-1?clientId=client-1");
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=needs_review&limit=50&offset=0", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith("/api/procedures?limit=50&offset=0", expect.anything());
  });

  it("reads clientId from detail URLs and renders the real answer draft and badge reason", async () => {
    fetchRouter({
      "GET /api/consultations/consultation-1?clientId=client-1": response({
        consultation: { ...consultation, answer: { body: "Five days", citations: [], confidence: 0.78 } },
      }),
      "GET /api/agent-runs?consultationId=consultation-1&limit=50&offset=0": response({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-1?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByText("How many days?")).toBeTruthy();
    expect(screen.getByText("Five days")).toBeTruthy();
    expect(screen.getByText("社労士の確認待ち")).toBeTruthy();
    expect(screen.getByText("確信度が低い")).toBeTruthy();
    expect(screen.queryByText("needs_review")).toBeNull();
  });

  it("groups bulk approval by client and posts each real Worker request", async () => {
    const first = { ...procedure, clientId: "client-1" };
    const second = { ...procedure, id: "procedure-2", clientId: "client-2", employeeName: "Biko Sato" };
    const fetchMock = fetchRouter({
      "GET /api/procedures?limit=50&offset=0": response({ procedures: [first, second], total: 2 }),
      "POST /api/procedures/bulk-approve": response({ results: [] }),
    });
    render(<ProcedureListPage />);
    expect(await screen.findByText("Biko Sato")).toBeTruthy();
    for (const checkbox of screen.getAllByRole("checkbox")) fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: /一括承認/ }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([input, init]) => String(input) === "/api/procedures/bulk-approve" && init?.method === "POST")).toHaveLength(2),
    );
  });

  it("does not fabricate a client id for grant courses and supports the optional client candidates", async () => {
    const fetchMock = fetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": response({
        grantCourses: [{ id: "course-1", name: "キャリアアップ助成金", sourceUrl: "https://example.test/course" }],
        total: 1,
      }),
      "GET /api/grant-candidates?clientId=client-9": response({ candidates: [] }),
    });
    window.history.pushState({}, "", "/admin/grants?clientId=client-9");
    render(<GrantCandidateListPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "コース" }));
    expect(await screen.findByText("キャリアアップ助成金")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/grant-courses?limit=50&offset=0", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith("/api/grant-candidates?clientId=client-9", expect.anything());
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("client-1"), expect.anything());
  });

  it("sends the clientId and consent before the first portal consultation submission", async () => {
    const fetchMock = fetchRouter({
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/notice": response({ purpose: "Purpose", retention: "Retention", scope: "Scope", noticeVersion: "v1" }),
      "GET /api/consents?clientId=client-1": response({ error: "consent_not_found" }, 404),
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": response({ consultations: [], total: 0 }),
      "POST /api/consents": response({ consent: { id: "consent-1" } }, 201),
      "POST /api/consultations": response({ consultationId: "consultation-2" }, 201),
    });
    render(<PortalConsultationPage />);
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.change(screen.getByRole("textbox", { name: /質問|相談内容/ }), { target: { value: "Question" } });
    fireEvent.change(screen.getByRole("textbox", { name: /件名|タイトル/ }), { target: { value: "Subject" } });
    fireEvent.click(screen.getByRole("button", { name: /送信|相談を送る/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consultations",
        expect.objectContaining({ method: "POST", body: expect.stringContaining('"clientId":"client-1"') }),
      ),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/consents", expect.objectContaining({ method: "POST" }));
  });

  it("renders partial procedure progress and exposes POST failures as an error state", async () => {
    fetchRouter({
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/procedures?clientId=client-1&limit=50&offset=0": response({ procedures: [{ ...procedure, progress: null }], total: 1 }),
    });
    render(<PortalProcedurePage />);
    expect(await screen.findByText("Aiko Sato")).toBeTruthy();
    expect(screen.queryByTestId("error-state")).toBeNull();
    fetchRouter({
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/employees?clientId=client-1&limit=50&offset=0": response({ employees: [], total: 0 }),
      "POST /api/employee-events": response({ error: "unavailable" }, 503),
    });
    render(<PortalEmployeePage />);
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    fireEvent.change(screen.getByRole("textbox", { name: /氏名|従業員名/ }), { target: { value: "佐藤 太郎" } });
    fireEvent.click(screen.getByRole("button", { name: /入社|登録/ }));
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });

  it("loads the principal in the shell and opens navigation on a narrow viewport without a fixed date", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    fetchRouter({ "GET /api/me": response({ role: "office", clientId: null }) });
    render(
      <AppShell>
        <span>content</span>
      </AppShell>,
    );
    expect(await screen.findByRole("button", { name: "メニュー" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "メニュー" }));
    expect(within(screen.getByRole("dialog")).getByText("相談")).toBeTruthy();
    expect(screen.queryByText(/2027年1月15日/)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("keeps client search and pagination in the URL and refetches after registration", async () => {
    const fetchMock = fetchRouter({
      "GET /api/clients?q=alpha&limit=50&offset=0": response({ clients: [], total: 0 }),
      "POST /api/clients": response({ client: { id: "client-new", name: "New Client" } }, 201),
      "GET /api/clients?limit=50&offset=0": response({ clients: [{ id: "client-new", name: "New Client" }], total: 1 }),
    });
    window.history.pushState({}, "", "/admin/clients?q=alpha&offset=0");
    render(<ClientListPage />);
    const searchInput = (await screen.findByRole("textbox", { name: "検索" })) as HTMLInputElement;
    expect(searchInput.value).toBe("alpha");
    fireEvent.click(screen.getByRole("button", { name: "顧問先を追加" }));
    fireEvent.change(screen.getByRole("textbox", { name: /顧問先名|会社名|名称/ }), { target: { value: "New Client" } });
    for (const label of ["都道府県", "市区町村", "業種", "従業員規模"])
      fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: label } });
    fireEvent.click(screen.getByRole("button", { name: /顧問先を追加|登録/ }));
    expect(await screen.findByText("New Client")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/clients", expect.objectContaining({ method: "POST" }));
  });

  it("paginates evidence by URL offset and uses a readable source label", async () => {
    const fetchMock = fetchRouter({
      "GET /api/evidence?limit=50&offset=0": response({
        evidence: [
          {
            id: "evidence-1",
            kind: "law",
            title: "労働基準法",
            locator: "第32条",
            sourceUrl: "https://laws.e-gov.go.jp/article/322AC0000000049",
            sourceVersion: "current",
            effectiveOn: "2026-01-01",
            excerpt: "本文",
          },
        ],
        total: 51,
      }),
    });
    render(<EvidenceListPage />);
    expect(await screen.findByText("労働基準法")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^https:\/\// })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "次へ" }));
    await waitFor(() => expect(window.location.search).toContain("offset=50"));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("offset=50"), expect.anything());
  });

  it("filters consultation rows through status tabs and exposes topic, reason, and confidence", async () => {
    const fetchMock = fetchRouter({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": response({
        consultations: [{ ...consultation, topic: "休暇", confidence: 0.78 }],
        total: 1,
      }),
      "GET /api/consultations?status=auto_answered&limit=50&offset=0": response({ consultations: [], total: 0 }),
    });
    render(<ConsultationListPage />);
    expect(await screen.findByText("休暇")).toBeTruthy();
    expect(screen.getAllByText("確信度が低い")).toHaveLength(2);
    expect(screen.getByText("78%")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "自動回答済み" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=auto_answered&limit=50&offset=0", expect.anything()));
    expect(window.location.search).toContain("status=auto_answered");
  });
});
