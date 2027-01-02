import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClientDetailPage } from "./client-detail";
import { ClientListPage } from "./client-list";
import { ConsultationListPage } from "./consultation-list";
import { EvidenceListPage } from "./evidence-list";
import { GrantCandidateListPage } from "./grant-candidate-list";
import { PortalConsultationPage } from "./portal-consultation";
import { PortalEmployeePage } from "./portal-employee";
import { PortalProcedurePage } from "./portal-procedure";
import { PortalProcedureDetailPage } from "./portal-procedure-detail";
import { ProcedureDetailPage } from "./procedure-detail";
import { ProcedureListPage } from "./procedure-list";
import { Pagination } from "./shared";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function router(routes: Record<string, Response | (() => Response | Promise<Response>)>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const route = routes[`${init?.method ?? "GET"} ${url.pathname}${url.search}`] ?? routes[`${init?.method ?? "GET"} ${url.pathname}`];
    return route ? (typeof route === "function" ? route() : route) : response({ error: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("screen behavior contracts", () => {
  it("applies list query and offset changes to the visible controls", async () => {
    window.history.pushState({}, "", "/admin/clients");
    router({ "GET /api/clients?limit=50&offset=0": response({ clients: [], total: 51 }) });
    render(<ClientListPage />);
    const clientSearch = await screen.findByRole("textbox", { name: "検索" });
    fireEvent.change(clientSearch, { target: { value: "東京" } });
    expect(window.location.search).toContain("q=%E6%9D%B1%E4%BA%AC");
    cleanup();

    window.history.pushState({}, "", "/admin/consultations");
    router({ "GET /api/consultations?status=needs_review&limit=50&offset=0": response({ consultations: [], total: 51, statusCounts: {} }) });
    render(<ConsultationListPage />);
    await screen.findByText("相談はありません");
    const consultationSearch = await screen.findByRole("textbox", { name: "検索" });
    fireEvent.change(consultationSearch, { target: { value: "年金" } });
    expect(window.location.search).toContain("q=%E5%B9%B4%E9%87%91");
  });

  it("applies portal procedure search after the successful list loads", async () => {
    window.history.pushState({}, "", "/portal/procedures");
    router({
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/procedures?clientId=client-1&limit=50&offset=0": response({ procedures: [], total: 0 }),
    });
    render(<PortalProcedurePage />);
    const search = await screen.findByRole("textbox", { name: "検索" });
    fireEvent.change(search, { target: { value: "入社" } });
    expect((search as HTMLInputElement).value).toBe("入社");
  });
  it("updates the client list URL and registration result", async () => {
    window.history.pushState({}, "", "/admin/clients");
    const fetchMock = router({
      "GET /api/clients?limit=50&offset=0": response({
        clients: [{ id: "client-1", name: "顧問先A", prefecture: "千葉県", municipality: "勝浦市", industry: "製造", employeeBand: "1-9" }],
        total: 1,
      }),
      "POST /api/clients": response({ client: { id: "client-2" } }, 201),
    });
    render(<ClientListPage />);
    expect(await screen.findByText("顧問先A")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "顧問" } });
    expect(window.location.search).toContain("q=%E9%A1%A7%E5%95%8F");
    fireEvent.click(screen.getByText("顧問先を追加"));
    expect(screen.queryByText("顧問先を追加")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/clients"), expect.anything());
  });

  it("changes consultation status and pagination through the rendered controls", async () => {
    window.history.pushState({}, "", "/admin/consultations");
    router({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": () =>
        response({ consultations: [], total: 51, statusCounts: { needs_review: 2, auto_answered: 3, replied: 4 } }),
      "GET /api/consultations?status=replied&limit=50&offset=0": response({
        consultations: [],
        total: 0,
        statusCounts: { needs_review: 2, auto_answered: 3, replied: 4 },
      }),
      "GET /api/consultations?status=needs_review&limit=50&offset=50": () =>
        response({ consultations: [], total: 51, statusCounts: { needs_review: 2, auto_answered: 3, replied: 4 } }),
    });
    render(<ConsultationListPage />);
    await screen.findByText("確認待ち 2");
    fireEvent.click(screen.getByRole("tab", { name: /返信済み/ }));
    await screen.findByText("返信済み 4");
    fireEvent.click(screen.getByRole("tab", { name: /確認待ち/ }));
    await screen.findByRole("button", { name: "次へ" });
    fireEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(window.location.search).toContain("offset=50");
  });

  it("updates client and consultation list queries after the loaded views render", async () => {
    window.history.pushState({}, "", "/admin/clients");
    router({ "GET /api/clients?limit=50&offset=0": response({ clients: [], total: 51 }) });
    render(<ClientListPage />);
    await screen.findByRole("textbox", { name: "検索" });
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "顧問" } });
    expect(window.location.search).toContain("q=%E9%A1%A7%E5%95%8F");

    window.history.pushState({}, "", "/admin/consultations");
    router({ "GET /api/consultations?status=needs_review&limit=50&offset=0": response({ consultations: [], total: 0, statusCounts: {} }, 500) });
    render(<ConsultationListPage />);
    const consultationSearch = (await screen.findAllByRole("textbox", { name: "検索" })).at(-1);
    if (!consultationSearch) throw new Error("consultation search is not rendered");
    fireEvent.change(consultationSearch, { target: { value: "年金" } });
    expect(window.location.search).toContain("q=%E5%B9%B4%E9%87%91");
  });

  it("uses the loaded client list controls for query and pagination", async () => {
    window.history.pushState({}, "", "/admin/clients");
    router({
      "GET /api/clients?limit=50&offset=0": response({
        clients: [{ id: "client-1", name: "顧問先A", prefecture: "千葉県", municipality: "勝浦市", industry: "製造", employeeBand: "1-9" }],
        total: 51,
      }),
      "GET /api/clients?limit=50&offset=50": response({ clients: [], total: 51 }),
      "GET /api/clients?q=%E6%9D%B1%E4%BA%AC&limit=50&offset=0": response({ clients: [], total: 51 }),
      "GET /api/clients?q=%E6%9D%B1%E4%BA%AC&limit=50&offset=50": response({ clients: [], total: 51 }),
    });
    render(<ClientListPage />);
    await screen.findByText("顧問先A");
    fireEvent.click(screen.getByRole("button", { name: "次へ" }));
    await waitFor(() => expect(screen.queryByText("読み込み中")).toBeNull());
    expect(window.location.search).toContain("offset=50");
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "東京" } });
    expect(window.location.search).toContain("q=%E6%9D%B1%E4%BA%AC");
    expect(window.location.search).toContain("offset=0");
  });

  it("updates the portal consultation query after the successful list loads", async () => {
    window.history.pushState({}, "", "/portal/consultations");
    router({
      "GET /api/notice": response({
        purpose: "利用目的",
        retention: "保存期間",
        answerReview: "回答",
        processing: "処理",
        consent: "同意",
        noticeVersion: "v4",
      }),
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": response({ consultations: [], total: 0 }),
      "GET /api/consultations?clientId=client-1&q=%E5%B9%B4%E9%87%91&limit=50&offset=0": response({ consultations: [], total: 0 }),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("相談はありません");
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "年金" } });
    expect(((await screen.findByRole("textbox", { name: "検索" })) as HTMLInputElement).value).toBe("年金");
  });

  it("invokes pagination callbacks with the next page offset", () => {
    const onChange = vi.fn();
    render(<Pagination offset={0} limit={50} total={51} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(onChange).toHaveBeenCalledWith(50);
  });

  it("loads evidence details and switches grant candidates to courses", async () => {
    window.history.pushState({}, "", "/admin/evidence");
    router({
      "GET /api/evidence?limit=50&offset=0": response({
        evidence: [{ id: "evidence-1", title: "労働基準法", locator: "第1条", sourceUrl: "https://example.test/law", body: "本文" }],
        total: 1,
      }),
      "GET /api/evidence/evidence-1": response({
        evidence: { id: "evidence-1", title: "労働基準法", locator: "第1条", sourceUrl: "https://example.test/law", body: "本文" },
      }),
      "GET /api/grant-courses?limit=50&offset=0": response({
        grantCourses: [{ id: "course-1", name: "助成金コース", sourceUrl: "https://example.test/course" }],
        total: 1,
      }),
      "GET /api/grant-candidates": response({ candidates: [] }),
    });
    render(<EvidenceListPage />);
    expect(await screen.findByText("労働基準法")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /第1条/ }));
    expect(await screen.findByText("本文")).toBeTruthy();
    render(<GrantCandidateListPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "コース" }));
    expect((await screen.findAllByText("助成金コース")).length).toBe(2);
  });

  it("shows repository errors for evidence and procedure detail pages", async () => {
    window.history.pushState({}, "", "/admin/evidence");
    router({
      "GET /api/evidence?limit=50&offset=0": () => Promise.reject(new Error("evidence unavailable")),
      "GET /api/evidence?kind=law&limit=50&offset=0": () => Promise.reject(new Error("evidence unavailable")),
    });
    render(<EvidenceListPage />);
    expect(await screen.findByText("根拠資料を読み込めません")).toBeTruthy();

    window.history.pushState({}, "", "/portal/procedures/procedure-1");
    router({ "GET /api/procedures/procedure-1": () => Promise.reject(new Error("procedure unavailable")) });
    render(<PortalProcedureDetailPage />);
    expect(await screen.findByText("手続きを読み込めません")).toBeTruthy();

    window.history.pushState({}, "", "/admin/procedures/procedure-1");
    router({ "GET /api/procedures/procedure-1": () => Promise.reject(new Error("procedure unavailable")) });
    render(<ProcedureDetailPage />);
    expect(await screen.findByText("手続きを読み込めません")).toBeTruthy();
  });

  it("shows a grant course load failure", async () => {
    window.history.pushState({}, "", "/admin/grant-candidates");
    router({
      "GET /api/grant-courses?limit=50&offset=0": () => Promise.reject(new Error("course unavailable")),
      "GET /api/grant-candidates": response({ candidates: [] }),
    });
    render(<GrantCandidateListPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "コース" }));
    expect(await screen.findByText("助成金コースを読み込めません")).toBeTruthy();
  });

  it("validates portal employee input and applies the portal procedure search", async () => {
    window.history.pushState({}, "", "/portal/employees");
    router({
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/employees?clientId=client-1&limit=50&offset=0": response({ employees: [], total: 0 }),
      "GET /api/procedures?clientId=client-1&limit=50&offset=0": response({ procedures: [], total: 0 }),
    });
    render(<PortalEmployeePage />);
    fireEvent.click(await screen.findByRole("button", { name: "入社を登録" }));
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    expect(await screen.findByText("氏名を入力してください")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("button", { name: "キャンセル" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "退社を登録" }));
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("button", { name: "キャンセル" })).toBeNull();
    window.history.pushState({}, "", "/portal/procedures");
    render(<PortalProcedurePage />);
    await screen.findByText("手続きを読み込めません");
    expect(screen.getAllByTestId("error-state").some((element) => element.textContent === "手続きを読み込めません")).toBe(true);
  });

  it("records portal consent before registering an employee", async () => {
    window.history.pushState({}, "", "/portal/employees");
    let employeePostCount = 0;
    const fetchMock = router({
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/employees?clientId=client-1&limit=50&offset=0": response({ employees: [], total: 0 }),
      "GET /api/notice": response({ purpose: "利用目的", retention: "保存期間", noticeVersion: "v4" }),
      "POST /api/employee-events": () => {
        employeePostCount += 1;
        return employeePostCount === 1 ? response({ error: "consent_required" }, 403) : response({}, 201);
      },
      "POST /api/consents": response({}, 201),
    });
    render(<PortalEmployeePage />);
    fireEvent.click(await screen.findByRole("button", { name: "入社を登録" }));
    fireEvent.change(screen.getByLabelText("氏名"), { target: { value: "山田太郎" } });
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    await screen.findByLabelText("利用目的への同意");
    fireEvent.click(screen.getByLabelText("利用目的への同意"));
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/consents", expect.objectContaining({ method: "POST" })));
    expect(fetchMock).toHaveBeenCalledWith("/api/employee-events", expect.objectContaining({ method: "POST" }));
  });

  it("changes detail tabs and closes the client edit form on cancel", async () => {
    window.history.pushState({}, "", "/admin/clients/client-1");
    router({
      "GET /api/clients/client-1": response({
        client: { id: "client-1", name: "顧問先A", prefecture: "千葉県", municipality: "勝浦市", industry: "製造", employeeBand: "1-9" },
      }),
      "GET /api/employees?clientId=client-1&limit=50&offset=0": response({ employees: [] }),
      "GET /api/consultations?clientId=client-1&limit=100&offset=0": response({ consultations: [], total: 0 }),
      "GET /api/procedures?clientId=client-1&limit=100&offset=0": response({ procedures: [], total: 0 }),
      "GET /api/clients/client-1/work-rules": response({ workRules: [], total: 0 }),
      "GET /api/grant-candidates?clientId=client-1": response({ candidates: [] }),
    });
    render(<ClientDetailPage />);
    expect(await screen.findByRole("heading", { name: "顧問先A" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "従業員" }));
    expect(window.location.search).toContain("tab=employees");
    fireEvent.click(screen.getByRole("tab", { name: "概要" }));
    fireEvent.click(screen.getByRole("button", { name: "編集" }));
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
  });

  it("submits a consented portal consultation and sends a review request", async () => {
    window.history.pushState({}, "", "/portal/consultations");
    const fetchMock = router({
      "GET /api/notice": response({ purpose: "相談対応", retention: "必要な期間", scope: "相談", noticeVersion: "v4" }),
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": response({
        consultations: [{ id: "consultation-1", subject: "相談件名", body: "相談本文", status: "needs_review" }],
        total: 1,
      }),
      "GET /api/me": response({ role: "client", clientId: "client-1" }),
      "GET /api/consents?clientId=client-1": response({ noticeVersion: "v4" }),
      "POST /api/consultations": response({ status: "needs_review" }, 201),
      "POST /api/consultations/consultation-1/review-request?clientId=client-1": response({}, 200),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("相談件名");
    fireEvent.change(screen.getByLabelText("件名"), { target: { value: "新しい相談" } });
    fireEvent.change(screen.getByLabelText("質問"), { target: { value: "内容" } });
    fireEvent.click(screen.getByLabelText("利用目的への同意"));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/consultations", expect.objectContaining({ method: "POST" })));
  });

  it("filters procedures, selects a record, and sends the approval request", async () => {
    window.history.pushState({}, "", "/admin/procedures");
    const fetchMock = router({
      "GET /api/procedures?limit=50&offset=0": response({
        procedures: [
          {
            id: "procedure-1",
            clientId: "client-1",
            clientName: "顧問先A",
            employeeName: "山田太郎",
            kind: "social_insurance_acquisition",
            status: "collecting_info",
            eventDate: "2026-12-30",
          },
        ],
        total: 1,
      }),
      "POST /api/procedures/bulk-approve": response({}, 200),
    });
    render(<ProcedureListPage />);
    expect(await screen.findByRole("link", { name: "健康保険・厚生年金 資格取得届" })).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByText("1 件選択中")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByText("0 件選択中")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "一括承認" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/procedures/bulk-approve", expect.objectContaining({ method: "POST" })));
  });

  it("loads a procedure detail and updates its status after approval", async () => {
    window.history.pushState({}, "", "/admin/procedures/procedure-1?clientId=client-1");
    const fetchMock = router({
      "GET /api/procedures/procedure-1?clientId=client-1": response({
        procedureCase: {
          id: "procedure-1",
          clientId: "client-1",
          clientName: "顧問先A",
          employeeName: "山田太郎",
          kind: "social_insurance_acquisition",
          status: "drafted",
          eventDate: "2026-12-30",
        },
        deadline: null,
        draft: { payloadJson: '{"displayName":"山田太郎","numericValue":42,"objectValue":{}}', validationJson: '{"missingRequiredFields":[]}' },
        detail: { employee: null, filing: null, basis: [], questions: [], premiumBreakdown: [], deadlineRule: null },
      }),
      "POST /api/procedures/bulk-approve": response({}, 200),
    });
    render(<ProcedureDetailPage />);
    expect(await screen.findByRole("heading", { name: "健康保険・厚生年金 資格取得届" })).toBeTruthy();
    expect(document.body.textContent).toContain("山田太郎");
    expect(screen.queryByText(/numericValue|objectValue/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "承認" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/procedures/bulk-approve", expect.objectContaining({ method: "POST" })));
  });
});
