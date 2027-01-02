import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PortalConsultationPage } from "./portal-consultation";
import { PortalEmployeePage } from "./portal-employee";
import { PortalProcedurePage } from "./portal-procedure";
import { PortalProcedureDetailPage } from "./portal-procedure-detail";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function installFetchRouter(routes: Record<string, Response | (() => Response | Promise<Response>)>) {
  routes = { "GET /api/me": jsonResponse({ role: "client", clientId: "client-1" }), ...routes };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = new URL(String(input), "http://localhost");
    const route = routes[`${init?.method ?? "GET"} ${requestUrl.pathname}${requestUrl.search}`] ?? routes[`${init?.method ?? "GET"} ${requestUrl.pathname}`];
    if (!route) return jsonResponse({ error: "not found" }, 404);
    return typeof route === "function" ? route() : route;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("PortalConsultationPage", () => {
  it("shows the fetched notice before consent and posts its notice version", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({
        purpose: "実際の相談を回答案の作成に使います。",
        retention: "必要な期間保存します。",
        scope: "実際の個人データを扱います。",
        noticeVersion: "v3",
      }),
      "GET /api/consents?clientId=client-1": jsonResponse({ error: "consent_not_found" }, 404),
      "POST /api/consents": jsonResponse({ consent: { id: "consent-1" } }, 201),
      "POST /api/consultations": jsonResponse({ consultationId: "new", status: "needs_review" }),
    });
    render(<PortalConsultationPage />);
    expect(await screen.findByText("実際の相談を回答案の作成に使います。")).toBeTruthy();
    expect(screen.getByText("実際の個人データを扱います。")).toBeTruthy();
    expect(screen.getByText("必要な期間保存します。")).toBeTruthy();
    expect(screen.getByText("実際の相談を回答案の作成に使います。").compareDocumentPosition(screen.getByRole("checkbox", { name: "利用目的への同意" }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consents",
        expect.objectContaining({ body: JSON.stringify({ clientId: "client-1", noticeVersion: "v3", consentedBy: "client-1" }) }),
      ),
    );
  });

  it("reposts consent when the stored latest consent is older than the fetched notice", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
      "GET /api/consents?clientId=client-1": jsonResponse({
        clientId: "client-1",
        noticeVersion: "v2",
        consentedBy: "client-1",
        consentedAt: "2026-12-22T00:00:00.000Z",
      }),
      "POST /api/consents": jsonResponse({ consent: { id: "consent-2" } }, 201),
      "POST /api/consultations": jsonResponse({ consultationId: "new", status: "needs_review" }),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("目的");
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consents",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ clientId: "client-1", noticeVersion: "v3", consentedBy: "client-1" }) }),
      ),
    );
  });

  it("records consent on submit without reading the stored consent list", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
      "POST /api/consents": jsonResponse({ clientId: "client-1", noticeVersion: "v3", consentedBy: "client-user" }, 201),
      "POST /api/consultations": jsonResponse({ consultationId: "new", status: "needs_review" }),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("目的");
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/consultations", expect.objectContaining({ method: "POST" })));
    const requests = fetchMock.mock.calls.map(([url, init]) => `${(init as RequestInit | undefined)?.method ?? "GET"} ${String(url)}`);
    expect(requests.filter((request) => request.startsWith("GET /api/consents"))).toEqual([]);
    expect(requests.indexOf("POST /api/consents")).toBeGreaterThan(-1);
    expect(requests.indexOf("POST /api/consents")).toBeLessThan(requests.indexOf("POST /api/consultations"));
  });

  it("keeps the send button disabled and the typed input while the notice is still loading", async () => {
    let resolveNotice: ((response: Response) => void) | undefined;
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": () =>
        new Promise<Response>((resolve) => {
          resolveNotice = resolve;
        }),
      "GET /api/consents?clientId=client-1": jsonResponse({ error: "consent_not_found" }, 404),
      "POST /api/consents": jsonResponse({ consent: { id: "consent-1" } }, 201),
      "POST /api/consultations": jsonResponse({ consultationId: "new", status: "needs_review" }),
    });
    render(<PortalConsultationPage />);
    const send = screen.getByRole("button", { name: "送信" }) as HTMLButtonElement;
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/notice")).toBe(true));
    fireEvent.change(screen.getByLabelText("件名"), { target: { value: "有給休暇" } });
    fireEvent.change(screen.getByLabelText("質問"), { target: { value: "残日数を教えてください" } });
    expect(send.disabled).toBe(true);
    fireEvent.click(send);
    expect(fetchMock).not.toHaveBeenCalledWith("/api/consents", expect.objectContaining({ method: "POST" }));
    expect(fetchMock).not.toHaveBeenCalledWith("/api/consultations", expect.objectContaining({ method: "POST" }));
    await act(async () => {
      resolveNotice?.(jsonResponse({ purpose: "利用目的", retention: "保存期間", scope: "対象", noticeVersion: "v3" }));
    });
    await waitFor(() => expect(send.disabled).toBe(false));
    expect((screen.getByLabelText("件名") as HTMLInputElement).value).toBe("有給休暇");
    expect((screen.getByLabelText("質問") as HTMLTextAreaElement).value).toBe("残日数を教えてください");
  });

  it("shows a notice error and disables consultation submission", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({ error: "unavailable" }, 503),
    });
    render(<PortalConsultationPage />);
    expect(await screen.findByTestId("notice-error-state")).toBeTruthy();
    expect(screen.getByText("利用目的を読み込めません")).toBeTruthy();
    expect((screen.getByRole("button", { name: "送信" }) as HTMLButtonElement).disabled).toBe(true);
    expect(fetchMock).not.toHaveBeenCalledWith("/api/consents", expect.anything());
  });

  it("does not show an own purpose or scope when the notice endpoint returns 404", async () => {
    installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({ error: "not_found" }, 404),
    });
    render(<PortalConsultationPage />);
    expect(await screen.findByText("利用目的を読み込めません")).toBeTruthy();
    expect(screen.queryByText(/労務相談への回答|架空データ|実際の個人データ/)).toBeNull();
    expect((screen.getByRole("button", { name: "送信" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("links each consultation row to its portal detail route", async () => {
    installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({
        consultations: [{ id: "consultation-1", subject: "有給休暇", question: "質問", status: "needs_review" }],
        total: 1,
      }),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
    });
    render(<PortalConsultationPage />);
    expect((await screen.findByText("有給休暇")).closest("a")?.getAttribute("href")).toBe("/portal/consultations/consultation-1");
  });
  it("shows why a pending consultation is being reviewed and acknowledges quota-stopped submissions", async () => {
    let listCalls = 0;
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": () => {
        listCalls += 1;
        return jsonResponse({ consultations: [], total: 0 });
      },
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象", noticeVersion: "v3" }),
      "POST /api/consents": jsonResponse({ clientId: "client-1", noticeVersion: "v3", consentedBy: "client-1" }, 201),
      "POST /api/consultations": jsonResponse({ consultationId: "new", reasons: ["ai_budget_exhausted"] }, 429),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("目的");
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    expect(await screen.findByText("相談を受け付けました。今日は AI による回答を止めているため、社労士が確認して返信します。")).toBeTruthy();
    expect(screen.queryByText("相談を送信できません")).toBeNull();
    await waitFor(() => expect(listCalls).toBe(2));
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations", expect.objectContaining({ method: "POST" }));
  });

  it("shows the review next step only while a consultation is pending", async () => {
    installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({
        consultations: [
          { id: "pending", subject: "確認中", question: "質問", status: "needs_review", reasons: ["invalid_model_output"] },
          { id: "replied", subject: "返信済み", question: "質問", status: "replied", reasons: ["ai_budget_exhausted"] },
        ],
        total: 2,
      }),
    });
    render(<PortalConsultationPage />);
    expect(await screen.findByText("AI が回答を作れなかったため、社労士が確認して返信します。")).toBeTruthy();
    expect(screen.queryByText("今日は AI による回答を止めているため、社労士が確認して返信します。")).toBeNull();
  });
  it("renders subjects, shows the submitted needs-review state, refetches, and clears the form", async () => {
    let listCalls = 0;
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": () => {
        listCalls += 1;
        return jsonResponse({
          consultations:
            listCalls === 1
              ? [{ id: "old", subject: "既存の件名", question: "既存の質問", status: "replied" }]
              : [{ id: "new", subject: "新しい件名", question: "新しい質問", status: "needs_review" }],
          total: 1,
        });
      },
      "POST /api/consents": jsonResponse({ clientId: "client-1", noticeVersion: "v3", consentedBy: "client-1", consentedAt: "2026-12-22T00:00:00.000Z" }, 201),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
      "POST /api/consultations": jsonResponse({ consultationId: "new", status: "needs_review", label: "確認待ち" }),
    });
    render(<PortalConsultationPage />);
    expect(await screen.findByText("既存の件名")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "新しい件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "新しい質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    expect(await screen.findByText("新しい件名")).toBeTruthy();
    expect(screen.getByText("確認待ち")).toBeTruthy();
    await waitFor(() => expect(listCalls).toBe(2));
    expect((screen.getByRole("textbox", { name: "件名" }) as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("textbox", { name: "質問" }) as HTMLInputElement).value).toBe("");
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations", expect.objectContaining({ method: "POST" }));
  });

  it("shows a submission error when consent is not checked", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
    });
    render(<PortalConsultationPage />);
    await screen.findByTestId("empty-state");
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "質問" } });
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    expect(screen.getByText(/同意/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/consultations", expect.objectContaining({ method: "POST" }));
  });

  it("submits a consultation, lists answers with evidence, and requests review for an automatic answer", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({
        consultations: [
          {
            id: "consultation-1",
            clientId: "client-1",
            clientName: "Alpha Foods",
            subject: "有給休暇",
            question: "週3日勤務の有給休暇は何日ですか",
            status: "auto_answered",
            label: "AI による回答",
            answer: { body: "5日です。", citations: [{ title: "労働基準法", locator: "第39条", sourceUrl: "https://laws.e-gov.go.jp/" }] },
          },
        ],
        total: 1,
      }),
      "POST /api/consultations": jsonResponse({ consultationId: "consultation-2", label: "AI による回答" }),
      "GET /api/consents?clientId=client-1": jsonResponse({ error: "consent_not_found" }, 404),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
      "POST /api/consents": jsonResponse({ consent: { id: "consent-1" } }, 201),
      "POST /api/consultations/consultation-1/review-request?clientId=client-1": jsonResponse({ consultationId: "consultation-1", status: "review_requested" }),
    });
    render(<PortalConsultationPage />);

    expect(await screen.findByText("週3日勤務の有給休暇は何日ですか")).toBeTruthy();
    expect(screen.getByText("AI による回答")).toBeTruthy();
    expect(screen.getByText("5日です。")).toBeTruthy();
    expect(screen.getByText("労働基準法")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /社労士.*確認|確認を依頼/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/consultations/consultation-1/review-request?clientId=client-1", expect.objectContaining({ method: "POST" })),
    );

    fireEvent.change(screen.getByRole("textbox", { name: /質問|相談内容/ }), { target: { value: "雇用保険について教えてください" } });
    fireEvent.change(screen.getByRole("textbox", { name: /件名|タイトル/ }), { target: { value: "雇用保険" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: /送信|相談を送る/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consultations",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ clientId: "client-1", subject: "雇用保険", body: "雇用保険について教えてください" }),
        }),
      ),
    );
  });

  it.each([
    { name: "loading", route: new Promise<Response>(() => {}) as unknown as Response, state: "loading-state" },
    { name: "empty", route: jsonResponse({ consultations: [], total: 0 }), state: "empty-state" },
    { name: "error", route: jsonResponse({ error: "unavailable" }, 503), state: "error-state" },
  ])("renders $name state", async ({ route, state }) => {
    installFetchRouter({
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": route,
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
    });
    render(<PortalConsultationPage />);
    expect(await screen.findByTestId(state)).toBeTruthy();
  });

  it("shows an error and never invents a client id when the principal has no clientId", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/me": jsonResponse({ role: "client", clientId: null }),
      "GET /api/consultations?limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("目的");
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    fireEvent.click(screen.getByRole("button", { name: "送信" }));
    expect(await screen.findByText("相談を送信できません")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("client-1"))).toBe(false);
  });

  it("keeps consultation submission disabled until the client loads and preserves typed values", async () => {
    let resolvePrincipal!: (response: Response) => void;
    const principal = new Promise<Response>((resolve) => {
      resolvePrincipal = resolve;
    });
    const fetchMock = installFetchRouter({
      "GET /api/me": () => principal,
      "GET /api/notice": jsonResponse({ purpose: "目的", retention: "保存期間", scope: "対象範囲", noticeVersion: "v3" }),
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "POST /api/consents": jsonResponse({ consent: { id: "consent-1" } }, 201),
      "POST /api/consultations": jsonResponse({ consultationId: "new", status: "needs_review" }),
    });
    render(<PortalConsultationPage />);
    await screen.findByText("目的");
    fireEvent.change(screen.getByRole("textbox", { name: "件名" }), { target: { value: "読み込み中の件名" } });
    fireEvent.change(screen.getByRole("textbox", { name: "質問" }), { target: { value: "読み込み中の質問" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "利用目的への同意" }));
    const submit = screen.getByRole("button", { name: "送信" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    resolvePrincipal(jsonResponse({ role: "client", clientId: "client-1" }));
    await waitFor(() => expect(submit.disabled).toBe(false));
    expect((screen.getByRole("textbox", { name: "件名" }) as HTMLInputElement).value).toBe("読み込み中の件名");
    expect((screen.getByRole("textbox", { name: "質問" }) as HTMLTextAreaElement).value).toBe("読み込み中の質問");
    fireEvent.click(submit);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consultations",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ clientId: "client-1", subject: "読み込み中の件名", body: "読み込み中の質問" }) }),
      ),
    );
  });
});

describe("PortalEmployeePage", () => {
  const employees = [{ id: "employee-1", displayName: "架空花子", hiredOn: "2026-04-01", leftOn: null, employmentType: "正社員" }];
  const installEmployeeRouter = () =>
    installFetchRouter({
      "GET /api/employees?clientId=client-1&limit=50&offset=0": () => jsonResponse({ employees, total: 1 }),
      "POST /api/employee-events": () => jsonResponse({ status: "collecting_info", questions: [] }),
    });
  const postedEvent = (fetchMock: ReturnType<typeof installFetchRouter>) => {
    const call = fetchMock.mock.calls.find(([input, init]) => String(input) === "/api/employee-events" && init?.method === "POST");
    return call ? JSON.parse(String(call[1]?.body)) : undefined;
  };
  const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("lists employees in a table without a search box", async () => {
    installEmployeeRouter();
    render(<PortalEmployeePage />);
    expect(await screen.findByText("架空花子")).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["氏名", "入社日", "雇用区分"]);
    expect(screen.getByText("2026/04/01")).toBeTruthy();
    expect(screen.getByText("正社員")).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("posts a join event with every field of the registration form", async () => {
    const fetchMock = installEmployeeRouter();
    render(<PortalEmployeePage />);
    await screen.findByText("架空花子");
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    act(() => {
      fill(/氏名/, "架空 太郎");
      fill(/入社日/, "2027-01-13");
      fill(/雇用区分/, "契約社員");
      fill(/生年月日/, "1990-04-02");
      fill(/性別/, "男性");
      fill(/報酬月額/, "320000");
    });
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    await waitFor(() =>
      expect(postedEvent(fetchMock)).toEqual({
        clientId: "client-1",
        kind: "join",
        employee: {
          displayName: "架空 太郎",
          hiredOn: "2027-01-13",
          employmentType: "契約社員",
          birthDate: "1990-04-02",
          gender: "男性",
          monthlyPayYen: 320000,
        },
      }),
    );
  });

  it("shows the prefecture-specific reason for an unsupported prefecture", async () => {
    installFetchRouter({
      "GET /api/employees?clientId=client-1&limit=50&offset=0": () => jsonResponse({ employees, total: 1 }),
      "POST /api/employee-events": () => jsonResponse({ error: "unsupported_prefecture", prefecture: "架空県" }, 400),
    });
    render(<PortalEmployeePage />);
    await screen.findByText("架空花子");
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    fill(/氏名/, "架空 太郎");
    fireEvent.click(screen.getByRole("button", { name: "入社を登録" }));
    expect(await screen.findByText("顧問先の都道府県（架空県）の健康保険料率が登録されていないため、保険料を計算できません")).toBeTruthy();
  });

  it("posts a leave event for the chosen employee", async () => {
    const fetchMock = installEmployeeRouter();
    render(<PortalEmployeePage />);
    await screen.findByText("架空花子");
    fireEvent.click(screen.getByRole("button", { name: "退社を登録" }));
    fill(/従業員/, "employee-1");
    fill(/退社日/, "2027-01-31");
    fill(/加入保険/, "雇用保険");
    fireEvent.click(screen.getByRole("button", { name: "退社を登録" }));
    await waitFor(() =>
      expect(postedEvent(fetchMock)).toMatchObject({
        clientId: "client-1",
        kind: "leave",
        employeeId: "employee-1",
        leaveDate: "2027-01-31",
        employee: { applicableInsurance: "雇用保険" },
      }),
    );
  });

  it.each([
    { name: "loading", route: new Promise<Response>(() => {}) as unknown as Response, state: "loading-state" },
    { name: "empty", route: jsonResponse({ employees: [], total: 0 }), state: "empty-state" },
    { name: "error", route: jsonResponse({ error: "unavailable" }, 503), state: "error-state" },
  ])("renders $name state", async ({ route, state }) => {
    installFetchRouter({ "GET /api/employees?clientId=client-1&limit=50&offset=0": route });
    render(<PortalEmployeePage />);
    expect(await screen.findByTestId(state)).toBeTruthy();
  });

  it("shows an error and never invents a client id when the principal request fails", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/me": jsonResponse({ error: "unavailable" }, 503),
    });
    render(<PortalEmployeePage />);
    expect(await screen.findByText("従業員を読み込めません")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("client-1"))).toBe(false);
  });

  it("keeps join registration disabled until the client loads and preserves typed values", async () => {
    let resolvePrincipal!: (response: Response) => void;
    const principal = new Promise<Response>((resolve) => {
      resolvePrincipal = resolve;
    });
    const fetchMock = installFetchRouter({
      "GET /api/me": () => principal,
      "GET /api/employees?clientId=client-1&limit=50&offset=0": jsonResponse({ employees, total: 1 }),
      "POST /api/employee-events": jsonResponse({ status: "collecting_info", questions: [] }),
    });
    render(<PortalEmployeePage />);
    fireEvent.click(await screen.findByRole("button", { name: "入社を登録" }));
    fill(/氏名/, "読み込み中 太郎");
    fill(/入社日/, "2027-01-13");
    const submit = screen.getByRole("button", { name: "入社を登録" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    resolvePrincipal(jsonResponse({ role: "client", clientId: "client-1" }));
    await screen.findByText("架空花子");
    await waitFor(() => expect(submit.disabled).toBe(false));
    expect((screen.getByLabelText(/氏名/) as HTMLInputElement).value).toBe("読み込み中 太郎");
    expect((screen.getByLabelText(/入社日/) as HTMLInputElement).value).toBe("2027-01-13");
    fireEvent.click(submit);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/employee-events",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            clientId: "client-1",
            kind: "join",
            employee: { displayName: "読み込み中 太郎", hiredOn: "2027-01-13", employmentType: "正社員" },
          }),
        }),
      ),
    );
  });
});

describe("PortalProcedurePage", () => {
  it("uses the Japanese employment insurance acquisition label", async () => {
    installFetchRouter({
      "GET /api/procedures?clientId=client-1&limit=50&offset=0": jsonResponse({
        procedures: [{ id: "procedure-1", clientId: "client-1", kind: "employment_insurance_acquisition", status: "drafted", employeeName: "架空花子" }],
        total: 1,
      }),
    });
    render(<PortalProcedurePage />);
    expect(await screen.findByText("雇用保険 資格取得届")).toBeTruthy();
    expect(screen.queryByText("employment_insurance_acquisition")).toBeNull();
  });

  it("links each procedure row to its detail page and has no answer form", async () => {
    installFetchRouter({
      "GET /api/procedures?clientId=client-1&limit=50&offset=0": jsonResponse({
        procedures: [
          { id: "procedure-1", clientId: "client-1", kind: "social_insurance_acquisition", status: "collecting_info", employeeName: "架空花子" },
          { id: "procedure-2", clientId: "client-1", kind: "social_insurance_loss", status: "drafted", employeeName: "架空 太郎" },
        ],
        total: 2,
      }),
    });
    render(<PortalProcedurePage />);
    await screen.findByText("架空花子");
    const hrefs = screen.getAllByTestId("row").map((row) => row.querySelector("a")?.getAttribute("href"));
    expect(hrefs).toEqual(["/portal/procedures/procedure-1", "/portal/procedures/procedure-2"]);
    expect(screen.queryByRole("button", { name: /回答/ })).toBeNull();
  });

  it.each([
    { name: "loading", route: new Promise<Response>(() => {}) as unknown as Response, state: "loading-state" },
    { name: "empty", route: jsonResponse({ procedures: [], total: 0 }), state: "empty-state" },
    { name: "error", route: jsonResponse({ error: "unavailable" }, 503), state: "error-state" },
  ])("renders $name state", async ({ route, state }) => {
    installFetchRouter({ "GET /api/procedures?clientId=client-1&limit=50&offset=0": route });
    render(<PortalProcedurePage />);
    expect(await screen.findByTestId(state)).toBeTruthy();
  });

  it("shows an error and never invents a client id when the principal has no clientId", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/me": jsonResponse({ role: "client", clientId: null }),
    });
    render(<PortalProcedurePage />);
    expect(await screen.findByText("手続きを読み込めません")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("client-1"))).toBe(false);
  });
});

describe("PortalProcedureDetailPage", () => {
  it("uses the approved short title in the heading and final breadcrumb", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          procedureCase: {
            id: "procedure-1",
            clientId: "client-1",
            clientName: "架空商事株式会社",
            employeeName: "架空花子",
            kind: "social_insurance_acquisition",
            status: "collecting_info",
            eventDate: "2027-01-13",
          },
          deadline: null,
          draft: null,
          deadlineRule: "事実発生日から 5 日以内",
          information: [],
        }),
      ),
    );
    window.history.pushState({}, "", "/portal/procedures/procedure-1");
    render(<PortalProcedureDetailPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "資格取得届" })).toBeTruthy();
    const breadcrumb = screen.getByRole("navigation", { name: "パンくず" });
    expect(breadcrumb.lastElementChild?.textContent).toBe("資格取得届");
  });
});
