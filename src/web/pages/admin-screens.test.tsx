import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClientDetailPage } from "./client-detail";
import { ClientListPage } from "./client-list";
import { ConsultationDetailPage } from "./consultation-detail";
import { ConsultationListPage } from "./consultation-list";
import { EvidenceListPage } from "./evidence-list";
import { GrantCandidateListPage } from "./grant-candidate-list";
import { PortalConsultationPage } from "./portal-consultation";
import { ProcedureDetailPage } from "./procedure-detail";
import { ProcedureListPage } from "./procedure-list";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function installFetchRouter(routes: Record<string, Response | (() => Response | Promise<Response>)>) {
  routes = { "GET /api/me": jsonResponse({ role: "office", clientId: null }), ...routes };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = new URL(String(input), "http://localhost");
    const route = routes[`${init?.method ?? "GET"} ${requestUrl.pathname}${requestUrl.search}`] ?? routes[`${init?.method ?? "GET"} ${requestUrl.pathname}`];
    if (!route) return jsonResponse({ error: "not found" }, 404);
    return typeof route === "function" ? route() : route;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("ConsultationListPage", () => {
  it("renders status tab labels with API counts and renders no count while counts are absent", async () => {
    installFetchRouter({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({
        consultations: [],
        total: 0,
        statusCounts: { needs_review: 9, auto_answered: 23, replied: 31 },
      }),
    });
    const { unmount } = render(<ConsultationListPage />);
    expect(await screen.findByRole("tab", { name: "確認待ち 9" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "自動回答済み 23" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "返信済み 31" })).toBeTruthy();

    unmount();
    installFetchRouter({ "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }) });
    render(<ConsultationListPage />);
    expect(await screen.findByRole("tab", { name: "確認待ち" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /確認待ち \d/ })).toBeNull();
  });
  it("loads rows and links details", async () => {
    installFetchRouter({
      "GET /api/consultations?status=needs_review&q=leave&limit=50&offset=0": jsonResponse({
        consultations: [
          {
            id: "consultation-1",
            clientId: "client-1",
            clientName: "Alpha Foods",
            subject: "leave policy",
            question: "How is leave calculated?",
            status: "new",
            createdAt: "2026-01-02T00:00:00Z",
            reasons: ["low_confidence"],
          },
        ],
        total: 1,
      }),
    });
    render(<ConsultationListPage />);

    const search = screen.getByRole("textbox", { name: "検索" });
    fireEvent.change(search, { target: { value: "leave" } });
    expect(await screen.findByText("leave policy")).toBeTruthy();
    expect(screen.getByRole("link", { name: "leave policy" }).getAttribute("href")).toBe("/admin/consultations/consultation-1?clientId=client-1");
    expect(screen.getByTestId("row")).toBeTruthy();
  });

  it("sends list query state", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?status=needs_review&q=leave&limit=50&offset=0": jsonResponse({
        consultations: [
          {
            id: "consultation-1",
            clientId: "client-1",
            clientName: "Alpha Foods",
            subject: "leave policy",
            question: "How is leave calculated?",
            status: "new",
            createdAt: "2026-01-02T00:00:00Z",
            reasons: ["low_confidence"],
          },
        ],
        total: 1,
      }),
    });
    render(<ConsultationListPage />);

    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "leave" } });
    await screen.findByText("leave policy");
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=needs_review&q=leave&limit=50&offset=0", expect.anything());
  });

  it("renders the empty state", async () => {
    installFetchRouter({ "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }) });
    window.history.pushState({}, "", "/admin/consultations");
    render(<ConsultationListPage />);
    expect(await screen.findByTestId("empty-state")).toBeTruthy();
  });

  it("renders the error state", async () => {
    installFetchRouter({ "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({ error: "unavailable" }, 503) });
    window.history.pushState({}, "", "/admin/consultations");
    render(<ConsultationListPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });

  it("requests and displays only the consultation status selected by each tab", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({
        consultations: [{ id: "needs-review", clientId: "client-1", subject: "確認待ちの相談", status: "needs_review", createdAt: "2026-12-22T00:00:00Z" }],
        total: 1,
      }),
      "GET /api/consultations?status=auto_answered&limit=50&offset=0": jsonResponse({
        consultations: [
          { id: "auto-answered", clientId: "client-1", subject: "自動回答済みの相談", status: "auto_answered", createdAt: "2026-12-22T00:00:00Z" },
        ],
        total: 1,
      }),
      "GET /api/consultations?status=replied&limit=50&offset=0": jsonResponse({
        consultations: [{ id: "replied", clientId: "client-1", subject: "返信済みの相談", status: "replied", createdAt: "2026-12-22T00:00:00Z" }],
        total: 1,
      }),
    });
    window.history.pushState({}, "", "/admin/consultations");
    render(<ConsultationListPage />);

    expect(await screen.findByText("確認待ちの相談")).toBeTruthy();
    expect(screen.queryByText("自動回答済みの相談")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "自動回答済み" }));
    expect(await screen.findByText("自動回答済みの相談")).toBeTruthy();
    expect(screen.queryByText("確認待ちの相談")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "返信済み" }));
    expect(await screen.findByText("返信済みの相談")).toBeTruthy();
    expect(screen.queryByText("自動回答済みの相談")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=needs_review&limit=50&offset=0", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=auto_answered&limit=50&offset=0", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=replied&limit=50&offset=0", expect.anything());
  });
});

describe("ConsultationDetailPage evidence", () => {
  it("renders the law excerpt instead of the full article body", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-excerpt?clientId=client-1": jsonResponse({
        consultation: {
          id: "consultation-excerpt",
          clientId: "client-1",
          subject: "有給休暇",
          status: "replied",
          answer: {
            body: "回答",
            citations: [
              {
                evidenceId: "evidence-1",
                title: "労働基準法",
                locator: "第39条",
                sourceUrl: "https://laws.e-gov.go.jp/",
                body: "第一文です。第二文です。但し第三文です。",
                excerpt: "第一文です。第二文です。…",
              },
            ],
          },
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-excerpt&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-excerpt?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByText("第一文です。第二文です。…")).toBeTruthy();
    expect(screen.queryByText("第一文です。第二文です。但し第三文です。")).toBeNull();
    expect(screen.getByRole("heading", { name: "質問" }).className).toContain("font-medium");
    expect(screen.getByRole("heading", { name: /労働基準法 第39条/ }).className).toContain("font-medium");
  });
});

describe("ConsultationDetailPage", () => {
  it("renders the client name before confidence in the detail meta line", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-client?clientId=client-1": jsonResponse({
        consultation: {
          id: "consultation-client",
          clientName: "Alpha Foods",
          subject: "leave",
          status: "replied",
          answer: { body: "answer", confidence: 0.91 },
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-client&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-client?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByText("Alpha Foods · 確信度 91%")).toBeTruthy();
  });
  it("does not render a dangling confidence separator when confidence is absent", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-no-confidence?clientId=client-1": jsonResponse({
        consultation: { id: "consultation-no-confidence", clientName: "Alpha Foods", subject: "leave", status: "replied", answer: { body: "answer" } },
      }),
      "GET /api/agent-runs?consultationId=consultation-no-confidence&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-no-confidence?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "leave" })).toBeTruthy();
    expect(screen.queryByText("Alpha Foods ·")).toBeNull();
  });
  it("shows evidence, confidence, agent runs, and approves a pending answer", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations/consultation-1?clientId=client-1": jsonResponse({
        consultation: {
          id: "consultation-1",
          clientId: "client-1",
          clientName: "Alpha Foods",
          subject: "leave policy",
          question: "How is leave calculated?",
          status: "needs_review",
          answer: {
            body: "The answer draft.",
            confidence: 0.78,
            disposition: "needs_review",
            approvedBy: null,
            citations: [
              { evidenceId: "evidence-1", title: "Labor Standards Act", locator: "Article 39", sourceUrl: "https://laws.e-gov.go.jp/article/322AC0000000049" },
            ],
          },
          reasons: ["low_confidence"],
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-1&limit=50&offset=0": jsonResponse({
        agentRuns: [
          {
            id: "run-1",
            consultationId: "consultation-1",
            task: "answer",
            model: "model",
            confidence: 0.78,
            decision: "needs_review",
            createdAt: "2026-01-02T00:00:00Z",
          },
        ],
        total: 1,
      }),
      "POST /api/consultations/consultation-1/approve": jsonResponse({ consultation: { id: "consultation-1", status: "approved" } }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-1?clientId=client-1");
    render(<ConsultationDetailPage />);

    expect(await screen.findByText("How is leave calculated?")).toBeTruthy();
    expect(screen.getByText("The answer draft.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "[1] Labor Standards Act Article 39" })).toBeTruthy();
    expect(screen.getByText("確信度 78%")).toBeTruthy();
    expect(screen.getByText("確信度が低い")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "AI の実行記録" }));
    expect(await screen.findByText("要確認")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /承認/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/consultations/consultation-1/approve?clientId=client-1", expect.objectContaining({ method: "POST" })),
    );
  });

  it("refreshes the consultation after approving and replying", async () => {
    let consultationGetCount = 0;
    const fetchMock = installFetchRouter({
      "GET /api/consultations/consultation-refresh-approve?clientId=client-1": () => {
        consultationGetCount += 1;
        return jsonResponse({
          consultation:
            consultationGetCount === 1
              ? { id: "consultation-refresh-approve", clientId: "client-1", subject: "相談", status: "needs_review", answer: { body: "回答", citations: [] } }
              : { id: "consultation-refresh-approve", clientId: "client-1", subject: "相談", status: "replied", answer: { body: "回答", citations: [] } },
        });
      },
      "GET /api/agent-runs?consultationId=consultation-refresh-approve&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
      "POST /api/consultations/consultation-refresh-approve/approve": jsonResponse({ consultation: { id: "consultation-refresh-approve", status: "replied" } }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-refresh-approve?clientId=client-1");
    render(<ConsultationDetailPage />);

    fireEvent.click(await screen.findByRole("button", { name: "承認して返信" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consultations/consultation-refresh-approve/approve?clientId=client-1",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(await screen.findByText("返信済み")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "承認して返信" })).toBeNull();
  });

  it("refreshes the consultation after requesting a review", async () => {
    let consultationGetCount = 0;
    const fetchMock = installFetchRouter({
      "GET /api/me": jsonResponse({ role: "client", clientId: "client-1" }),
      "GET /api/consultations?clientId=client-1&limit=50&offset=0": () => {
        consultationGetCount += 1;
        return jsonResponse({
          consultations:
            consultationGetCount === 1
              ? [{ id: "consultation-refresh-review", clientId: "client-1", subject: "相談", status: "auto_answered", answer: { body: "回答", citations: [] } }]
              : [
                  {
                    id: "consultation-refresh-review",
                    clientId: "client-1",
                    subject: "相談",
                    status: "review_requested",
                    answer: { body: "回答", citations: [] },
                  },
                ],
          total: 1,
        });
      },
      "POST /api/consultations/consultation-refresh-review/review-request?clientId=client-1": jsonResponse({
        consultationId: "consultation-refresh-review",
        status: "review_requested",
      }),
    });
    render(<PortalConsultationPage />);

    fireEvent.click(await screen.findByRole("button", { name: /確認を依頼/ }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consultations/consultation-refresh-review/review-request?clientId=client-1",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(await screen.findByText("社労士の確認待ち")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /確認を依頼/ })).toBeNull();
  });

  it("keeps the consultation detail header responsive and the approval button on one line", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-layout?clientId=client-layout": jsonResponse({
        consultation: {
          id: "consultation-layout",
          clientId: "client-layout",
          subject: "育児休業の取得要件",
          status: "pending",
          answer: { body: "回答", citations: [] },
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-layout&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-layout?clientId=client-layout");
    render(<ConsultationDetailPage />);

    const detailHeader = await screen.findByTestId("detail-header");
    expect(detailHeader.className).toContain("flex-col");
    expect(detailHeader.className).toContain("md:flex-row");
    expect(screen.getByRole("button", { name: "承認して返信" }).className).toContain("whitespace-nowrap");
  });

  it("renders the consultation breadcrumb, header badges, answer panel, citations, and run panel", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-3?clientId=client-3": jsonResponse({
        consultation: {
          id: "consultation-3",
          clientId: "client-3",
          subject: "育児休業の取得要件",
          question: "育児休業を取得できる条件を確認したい",
          status: "pending",
          reasons: ["low_confidence", "missing_evidence"],
          answer: {
            body: "第一段落です。\n\n第二段落です。",
            confidence: 0.78,
            citations: [
              { evidenceId: "evidence-1", title: "育児・介護休業法", locator: "第5条", sourceUrl: "https://elaws.e-gov.go.jp/document?lawid=403AC0000000076" },
              {
                evidenceId: "evidence-2",
                title: "育児休業制度の案内",
                locator: "2ページ",
                sourceUrl: "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000130583.html",
              },
            ],
          },
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-3&limit=50&offset=0": jsonResponse({
        agentRuns: [{ id: "run-3", consultationId: "consultation-3", task: "answer", decision: "needs_review", createdAt: "2027-01-15T07:48:00Z" }],
        total: 1,
      }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-3?clientId=client-3");
    render(<ConsultationDetailPage />);

    const breadcrumb = await screen.findByRole("navigation", { name: "パンくず" });
    expect(within(breadcrumb).getByRole("link", { name: "相談" }).getAttribute("href")).toBe("/admin/consultations");
    expect(within(breadcrumb).getByText("育児休業の取得要件")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "育児休業の取得要件" })).toBeTruthy();
    expect(screen.getAllByTestId("reason-badge")).toHaveLength(2);
    expect(screen.getByText("確信度 78%")).toBeTruthy();
    expect(within(screen.getByTestId("detail-header")).getByRole("button", { name: "承認して返信" })).toBeTruthy();

    expect(screen.getByRole("tab", { name: "回答" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("heading", { name: "質問" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "AI の回答案" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "根拠" })).toBeTruthy();
    expect(screen.getByText("第一段落です。")).toBeTruthy();
    expect(screen.getByText("第二段落です。")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "[1] 育児・介護休業法 第5条" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "https://elaws.e-gov.go.jp/document?lawid=403AC0000000076" }).getAttribute("href")).toBe(
      "https://elaws.e-gov.go.jp/document?lawid=403AC0000000076",
    );
    expect(screen.getByRole("heading", { name: "[2] 育児休業制度の案内 2ページ" })).toBeTruthy();
    expect(screen.queryByText("answer")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "AI の実行記録" }));
    expect(await screen.findByText("AI の回答案")).toBeTruthy();
    expect(screen.getByText("要確認")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "AI の回答案" })).toBeNull();
  });

  it("does not offer approval for replied or auto-answered consultations and offers editing only before reply", async () => {
    for (const status of ["replied", "auto_answered"]) {
      cleanup();
      installFetchRouter({
        [`GET /api/consultations/consultation-${status}?clientId=client-4`]: jsonResponse({
          consultation: {
            id: `consultation-${status}`,
            clientId: "client-4",
            subject: `${status} subject`,
            status,
            answer: { body: "回答", confidence: 0.9, citations: [] },
          },
        }),
        [`GET /api/agent-runs?consultationId=consultation-${status}&limit=50&offset=0`]: jsonResponse({ agentRuns: [], total: 0 }),
      });
      window.history.pushState({}, "", `/admin/consultations/consultation-${status}?clientId=client-4`);
      render(<ConsultationDetailPage />);
      expect(await screen.findByRole("heading", { level: 1, name: `${status} subject` })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "承認して返信" })).toBeNull();
      expect(screen.queryByRole("button", { name: "編集" }) !== null).toBe(status === "auto_answered");
    }
  });

  it("lets office staff edit and cancel an unapproved answer draft", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations/consultation-edit?clientId=client-1": jsonResponse({
        consultation: { id: "consultation-edit", subject: "相談", question: "質問", status: "needs_review", answer: { body: "一行目\n二行目", citations: [] } },
      }),
      "GET /api/agent-runs?consultationId=consultation-edit&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
      "PUT /api/consultations/consultation-edit/answer": () => jsonResponse({ answer: { body: "保存した回答" } }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-edit?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByRole("button", { name: "編集" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "編集" }));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("一行目\n二行目");
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("一行目")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "編集" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "保存した回答" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/consultations/consultation-edit/answer",
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ body: "保存した回答" }) }),
      ),
    );
    expect(await screen.findByText("保存した回答")).toBeTruthy();
  });

  it("uses the outline variant for the edit button and preserves typed text after a failed save", async () => {
    let saveAttempts = 0;
    installFetchRouter({
      "GET /api/consultations/consultation-save-failure?clientId=client-1": jsonResponse({
        consultation: {
          id: "consultation-save-failure",
          subject: "相談",
          question: "質問",
          status: "needs_review",
          answer: { body: "元の回答", citations: [] },
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-save-failure&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
      "PUT /api/consultations/consultation-save-failure/answer": () => {
        saveAttempts += 1;
        return saveAttempts === 1 ? jsonResponse({ error: "unavailable" }, 503) : jsonResponse({ answer: { body: "保存した回答" } });
      },
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-save-failure?clientId=client-1");
    render(<ConsultationDetailPage />);
    const editButton = await screen.findByRole("button", { name: "編集" });
    expect(editButton.className).toContain("border");
    expect(editButton.className).toContain("bg-[var(--color-background)]");
    expect(editButton.className).not.toContain("bg-[var(--color-primary)]");

    fireEvent.click(editButton);
    const editor = screen.getByRole("textbox", { name: "AI の回答案" });
    fireEvent.change(editor, { target: { value: "入力した回答" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect((await screen.findByRole("alert")).textContent).toBe("保存できませんでした");
    expect((screen.getByRole("textbox", { name: "AI の回答案" }) as HTMLTextAreaElement).value).toBe("入力した回答");

    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "編集" }));
    fireEvent.change(screen.getByRole("textbox", { name: "AI の回答案" }), { target: { value: "次の回答" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not expose answer draft editing to a client principal", async () => {
    installFetchRouter({
      "GET /api/me": jsonResponse({ role: "client", clientId: "client-1" }),
      "GET /api/consultations/consultation-client-draft?clientId=client-1": jsonResponse({
        consultation: { id: "consultation-client-draft", subject: "相談", status: "needs_review", answer: { body: "非公開の下書き", citations: [] } },
      }),
      "GET /api/agent-runs?consultationId=consultation-client-draft&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-client-draft?clientId=client-1");
    render(<ConsultationDetailPage />);
    await screen.findByRole("heading", { name: "相談" });
    expect(screen.queryByRole("button", { name: "編集" })).toBeNull();
  });

  it("labels human edits separately from AI execution records", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-human-edit?clientId=client-1": jsonResponse({
        consultation: { id: "consultation-human-edit", subject: "相談", status: "needs_review", answer: { body: "回答", citations: [] } },
      }),
      "GET /api/agent-runs?consultationId=consultation-human-edit&limit=50&offset=0": jsonResponse({
        agentRuns: [{ id: "run-human-edit", task: "human_edit", model: "office", decision: "human_edit", confidence: null, createdAt: "2026-12-22T00:00:00Z" }],
        total: 1,
      }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-human-edit?clientId=client-1");
    render(<ConsultationDetailPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "AI の実行記録" }));
    expect(await screen.findByText("社労士による編集")).toBeTruthy();
  });

  it("shows the auto-answer label and an error state for a missing consultation", async () => {
    installFetchRouter({
      "GET /api/consultations/consultation-2?clientId=client-1": jsonResponse({
        consultation: {
          id: "consultation-2",
          status: "auto_answered",
          label: "AI による回答",
          answer: { body: "Approved answer.", confidence: 0.99, citations: [] },
        },
      }),
      "GET /api/agent-runs?consultationId=consultation-2&limit=50&offset=0": jsonResponse({ agentRuns: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations/consultation-2?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByText("AI が自動回答済み")).toBeTruthy();
    expect(screen.getByText("Approved answer.")).toBeTruthy();

    installFetchRouter({ "GET /api/consultations/missing?clientId=client-1": jsonResponse({ error: "not_found" }, 404) });
    window.history.pushState({}, "", "/admin/consultations/missing?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });

  it("renders consultation tabs from the URL status and requests the selected status", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
      "GET /api/consultations?status=auto_answered&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
    });
    window.history.pushState({}, "", "/admin/consultations?status=auto_answered");
    render(<ConsultationListPage />);

    expect(await screen.findByTestId("empty-state")).toBeTruthy();
    expect(screen.getByRole("tablist")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "確認待ち" }).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("tab", { name: "自動回答済み" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "返信済み" }).getAttribute("aria-selected")).toBe("false");
    fireEvent.click(screen.getByRole("tab", { name: "返信済み" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/consultations?status=replied&limit=50&offset=0", expect.anything()));
    expect(screen.getByRole("tab", { name: "返信済み" }).getAttribute("aria-selected")).toBe("true");
  });

  it("uses the approved tab spacing classes", async () => {
    installFetchRouter({
      "GET /api/consultations?status=needs_review&limit=50&offset=0": jsonResponse({ consultations: [], total: 0 }),
    });
    render(<ConsultationListPage />);

    for (const tab of await screen.findAllByRole("tab")) {
      expect(tab.className.split(" ")).toEqual(expect.arrayContaining(["whitespace-nowrap", "px-2", "md:px-3"]));
    }
  });
});

describe("ProcedureListPage", () => {
  it("renders selectable rows and posts selected procedure case ids for bulk approval", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/procedures?limit=50&offset=0": jsonResponse({
        procedures: [
          {
            id: "procedure-1",
            clientId: "client-1",
            employeeId: "employee-1",
            employeeName: "Employee",
            kind: "paid_leave",
            status: "drafted",
            eventDate: "2026-01-02",
          },
        ],
        total: 1,
      }),
      "POST /api/procedures/bulk-approve": jsonResponse({ results: [{ procedureCaseId: "procedure-1", status: "submission_waiting" }] }),
    });
    render(<ProcedureListPage />);

    expect((await screen.findAllByText("Employee")).length).toBe(3);
    expect(screen.getByRole("link", { name: /Employee/ }).getAttribute("href")).toBe("/admin/procedures/procedure-1?clientId=client-1");
    const approve = screen.getByRole("button", { name: /一括承認/ });
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect((approve as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(approve);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/procedures/bulk-approve",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ procedureCaseIds: ["procedure-1"] }) }),
      ),
    );
  });

  it("renders loading, empty, and error states", async () => {
    installFetchRouter({ "GET /api/procedures?limit=50&offset=0": new Promise<Response>(() => {}) as unknown as Response });
    render(<ProcedureListPage />);
    expect(screen.getByTestId("loading-state")).toBeTruthy();

    installFetchRouter({ "GET /api/procedures?limit=50&offset=0": jsonResponse({ procedures: [], total: 0 }) });
    render(<ProcedureListPage />);
    expect(await screen.findByTestId("empty-state")).toBeTruthy();

    installFetchRouter({ "GET /api/procedures?limit=50&offset=0": jsonResponse({ error: "unavailable" }, 503) });
    render(<ProcedureListPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });
});

const acquisitionDetail = (overrides: { status?: string; questions?: Array<{ question: string; answer: string | null }> } = {}) => ({
  procedureCase: { id: "procedure-1", clientId: "client-1", kind: "social_insurance_acquisition", status: overrides.status ?? "drafted" },
  deadline: { dueOn: "2027-01-18" },
  draft: { payloadJson: "{}", validationJson: JSON.stringify({ errors: [] }) },
  detail: {
    clientName: "Alpha Foods",
    employee: { displayName: "山田太郎", ageYears: 42, hiredOn: "2027-01-13" },
    filing: {
      monthlyPayYen: 320000,
      health: { grade: 23, standardRemunerationYen: 320000 },
      pension: { grade: 20, standardRemunerationYen: 320000 },
      premiumBreakdown: [
        { item: "health", rate: 0.0973, employeeAmountYen: 15568 },
        { item: "care", rate: 0.0162, employeeAmountYen: 2592 },
        { item: "support", rate: 0.0023, employeeAmountYen: 368 },
        { item: "pension", rate: 0.183, employeeAmountYen: 29280 },
      ],
    },
    deadlineRule: "事実発生から5日以内",
    basis: [
      {
        title: "健康保険法施行規則",
        locator: "第24条",
        body: "届出（様式第三号によるもの。以下同じ。）は、五日以内に提出するものとする。ただし、この限りでない。",
        sourceUrl: "https://laws.e-gov.go.jp/law/health",
      },
      {
        title: "厚生年金保険法施行規則",
        locator: "第15条",
        body: "取得の届出は、五日以内に行うものとする。次の文。",
        sourceUrl: "https://laws.e-gov.go.jp/law/pension",
      },
    ],
    questions: overrides.questions ?? [
      { question: "住所を入力してください。", answer: "千葉県勝浦市" },
      { question: "雇用形態を入力してください。", answer: null },
    ],
  },
});

const openProcedure = () => {
  window.history.pushState({}, "", "/admin/procedures/procedure-1?clientId=client-1");
  render(<ProcedureDetailPage />);
};

const pageText = () => document.body.textContent?.replace(/\s+/g, "") ?? "";

describe("ProcedureDetailPage", () => {
  it("shows the breadcrumb, title, employee, filing data, premiums, deadline, law cards and questions", async () => {
    installFetchRouter({ "GET /api/procedures/procedure-1?clientId=client-1": jsonResponse(acquisitionDetail()) });
    openProcedure();

    expect(await screen.findByRole("heading", { level: 1, name: "健康保険・厚生年金 資格取得届" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "手続き" })).toHaveAttribute("href", "/admin/procedures");
    expect(screen.getByText("資格取得届")).toBeTruthy();
    for (const expected of [
      "AlphaFoods",
      "山田太郎42歳",
      "入社日2027年1月13日",
      "報酬月額320,000円",
      "健康保険第23級",
      "厚生年金保険第20級",
      "健康保険9.73%15,568円",
      "介護保険1.62%2,592円",
      "子ども・子育て支援金0.23%368円",
      "厚生年金保険18.3%29,280円",
      "47,808円",
      "2027年1月18日",
      "事実発生から5日以内",
      "[1]健康保険法施行規則第24条",
      "[2]厚生年金保険法施行規則第15条",
      "届出（様式第三号によるもの。以下同じ。）は、五日以内に提出するものとする。…",
      "取得の届出は、五日以内に行うものとする。…",
      "住所を入力してください。",
      "千葉県勝浦市",
      "雇用形態を入力してください。",
    ])
      expect(pageText()).toContain(expected.replace(/\s+/g, ""));
    expect(pageText()).not.toContain("ただし、この限りでない");
    expect(pageText()).not.toContain("次の文。");
  });

  it("keeps listing missing required fields of an incomplete draft", async () => {
    const response = acquisitionDetail({ status: "collecting_info" });
    installFetchRouter({
      "GET /api/procedures/procedure-1?clientId=client-1": jsonResponse({
        ...response,
        draft: { payloadJson: "{}", validationJson: JSON.stringify({ missingRequiredFields: ["monthlyPayYen"] }) },
        detail: { ...response.detail, filing: null },
      }),
    });
    openProcedure();
    expect(await screen.findByText("monthlyPayYen")).toBeTruthy();
  });

  it.each([
    { status: "drafted", label: "AI が作成済み", approvable: true },
    { status: "submission_waiting", label: "承認済み・送信待ち", approvable: false },
    { status: "collecting_info", label: "情報待ち", approvable: false },
  ])("shows the $status badge and offers approval only when drafted", async ({ status, label, approvable }) => {
    installFetchRouter({ "GET /api/procedures/procedure-1?clientId=client-1": jsonResponse(acquisitionDetail({ status })) });
    openProcedure();
    expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "承認" }) !== null).toBe(approvable);
  });

  it("approves with the client scope header and updates the badge", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/procedures/procedure-1?clientId=client-1": jsonResponse(acquisitionDetail()),
      "POST /api/procedures/bulk-approve": jsonResponse({ approved: 1 }),
    });
    openProcedure();
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));
    expect(await screen.findByText("承認済み・送信待ち")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "承認" })).toBeNull();
    const call = fetchMock.mock.calls.find(([input]) => String(input) === "/api/procedures/bulk-approve");
    expect(call?.[1]?.method).toBe("POST");
    expect(new Headers(call?.[1]?.headers).get("X-Client-Id")).toBe("client-1");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ procedureCaseIds: ["procedure-1"] });
  });

  it("keeps the draft badge and shows an error when approval fails", async () => {
    installFetchRouter({
      "GET /api/procedures/procedure-1?clientId=client-1": jsonResponse(acquisitionDetail()),
      "POST /api/procedures/bulk-approve": jsonResponse({ error: "forbidden" }, 403),
    });
    openProcedure();
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));
    expect(await screen.findByTestId("error-state")).toBeTruthy();
    expect(screen.getByText("AI が作成済み")).toBeTruthy();
    expect(screen.queryByText("承認済み・送信待ち")).toBeNull();
  });
});

describe("ClientListPage", () => {
  it("loads client rows with list query state and links each row to its detail", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/clients?q=food&limit=50&offset=0": jsonResponse({
        clients: [{ id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" }],
        total: 1,
      }),
    });
    render(<ClientListPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "food" } });
    expect(await screen.findByText("Alpha Foods")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Alpha Foods" }).getAttribute("href")).toBe("/admin/clients/client-1");
    expect(screen.getByTestId("row")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/clients?q=food&limit=50&offset=0", expect.anything());
  });

  it("shows the approved columns with the municipality only and hides the industry on narrow screens", async () => {
    installFetchRouter({
      "GET /api/clients?limit=50&offset=0": jsonResponse({
        clients: [{ id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" }],
        total: 1,
      }),
    });
    window.history.pushState({}, "", "/admin/clients");
    render(<ClientListPage />);
    expect(await screen.findByText("勝浦市")).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["顧問先", "所在地", "業種", "従業員"]);
    expect(screen.queryByText(/千葉県/)).toBeNull();
    for (const cell of [screen.getByRole("columnheader", { name: "業種" }), screen.getByText("食品").closest("td")])
      expect(cell?.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(screen.getByRole("columnheader", { name: "所在地" }).className).not.toMatch(/(^|\s)hidden(\s|$)/);
    for (const header of screen.getAllByRole("columnheader")) expect(header.className).toContain("font-medium");
  });

  it("registers a client, rejects a blank name without a request, and renders empty and error states", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/clients?limit=50&offset=0": jsonResponse({ clients: [], total: 0 }),
      "POST /api/clients": jsonResponse({ client: { id: "client-new", name: "New Client" } }, 201),
    });
    render(<ClientListPage />);
    expect(await screen.findByTestId("empty-state")).toBeTruthy();
    expect(screen.getByRole("button", { name: "顧問先を追加" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /顧問先名|会社名|名称/ })).toBeNull();
    const postCountBeforeBlankSubmit = fetchMock.mock.calls.filter(([input, init]) => String(input) === "/api/clients" && init?.method === "POST").length;
    fireEvent.click(screen.getByRole("button", { name: "顧問先を追加" }));
    expect(screen.getByRole("textbox", { name: /顧問先名|会社名|名称/ })).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([input, init]) => String(input) === "/api/clients" && init?.method === "POST").length).toBe(postCountBeforeBlankSubmit);

    fireEvent.change(screen.getByRole("textbox", { name: /顧問先名|会社名|名称/ }), { target: { value: "New Client" } });
    for (const label of ["都道府県", "市区町村", "業種", "従業員規模"]) {
      fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: label } });
    }
    fireEvent.click(screen.getByRole("button", { name: /登録/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/clients",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ name: "New Client", prefecture: "都道府県", municipality: "市区町村", industry: "業種", employeeBand: "従業員規模" }),
        }),
      ),
    );

    installFetchRouter({ "GET /api/clients?limit=50&offset=0": jsonResponse({ error: "unavailable" }, 503) });
    render(<ClientListPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });
});

const alphaClient = { id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" };

const clientRoutes = (overrides: Record<string, Response | (() => Response)> = {}) => ({
  "GET /api/clients/client-1": jsonResponse({ client: alphaClient }),
  "GET /api/employees?clientId=client-1&limit=50&offset=0": jsonResponse({
    employees: [{ id: "employee-1", clientId: "client-1", displayName: "Aiko Sato", hiredOn: "2024-04-01", leftOn: null, employmentType: "full_time" }],
    total: 1,
  }),
  "GET /api/consultations": jsonResponse({
    consultations: [1, 3, 4, 2].map((day) => ({
      id: `consultation-${day}`,
      clientId: "client-1",
      subject: `相談件名${day}`,
      status: "new",
      createdAt: `2026-12-0${day}T03:00:00Z`,
    })),
    total: 4,
  }),
  "GET /api/procedures": jsonResponse({
    procedures: ["2027-03-01", "2027-01-01", "2027-04-01", "2027-02-01"].map((dueOn, index) => ({
      id: `procedure-${index}`,
      clientId: "client-1",
      kind: `手続き種別${dueOn.slice(5, 7)}`,
      status: "drafted",
      dueOn,
    })),
    total: 4,
  }),
  "GET /api/clients/client-1/work-rules": jsonResponse({
    workRules: [{ id: "rule-1", clientId: "client-1", version: "v1", effectiveOn: "2026-04-01", sourceName: "就業規則本則" }],
    total: 1,
  }),
  "GET /api/grant-candidates": jsonResponse({ candidates: [] }),
  ...overrides,
});

const openClient = (search = "") => {
  window.history.pushState({}, "", `/admin/clients/client-1${search}`);
  render(<ClientDetailPage />);
};

describe("ClientDetailPage", () => {
  it("shows the breadcrumb and the overview with counts, newest consultations and nearest deadlines", async () => {
    installFetchRouter(clientRoutes());
    openClient();
    expect(await screen.findByRole("heading", { level: 1, name: "Alpha Foods" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "顧問先" })).toHaveAttribute("href", "/admin/clients");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["概要", "従業員", "相談", "手続き", "就業規則", "助成金"]);
    for (const heading of ["基本情報", "関連情報", "直近の相談", "期限の近い手続き"]) expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    for (const expected of ["相談4件", "手続き4件", "就業規則1件"]) expect(pageText()).toContain(expected);
    const rowsOf = (heading: string) =>
      within(screen.getByRole("heading", { name: heading }).parentElement as HTMLElement)
        .getAllByRole("link")
        .map((link) => link.textContent);
    expect(rowsOf("直近の相談")).toEqual(["相談件名4", "相談件名3", "相談件名2"]);
    expect(rowsOf("期限の近い手続き")).toEqual(["手続き種別01", "手続き種別02", "手続き種別03"]);
  });

  it.each([
    { tab: "employees", label: "従業員", content: "Aiko Sato" },
    { tab: "consultations", label: "相談", content: "相談件名1" },
    { tab: "procedures", label: "手続き", content: "手続き種別04" },
    { tab: "work-rules", label: "就業規則", content: "就業規則本則" },
    { tab: "grants", label: "助成金", content: "助成金候補はありません" },
  ])("reflects the $tab tab in the URL and restores it from the URL", async ({ tab, label, content }) => {
    installFetchRouter(clientRoutes());
    openClient();
    fireEvent.click(await screen.findByRole("tab", { name: label }));
    expect(new URLSearchParams(window.location.search).get("tab")).toBe(tab);
    expect(pageText()).toContain(content.replace(/\s+/g, ""));
    cleanup();

    installFetchRouter(clientRoutes());
    openClient(`?tab=${tab}`);
    expect(await screen.findByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
    expect(pageText()).toContain(content.replace(/\s+/g, ""));
  });

  it("saves edited attributes with PUT and shows the saved values", async () => {
    const fetchMock = installFetchRouter(clientRoutes({ "PUT /api/clients/client-1": jsonResponse({ client: { ...alphaClient, name: "Beta Foods" } }) }));
    openClient();
    fireEvent.click(await screen.findByRole("button", { name: "編集" }));
    fireEvent.change(screen.getByRole("textbox", { name: "顧問先名" }), { target: { value: "Beta Foods" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Beta Foods" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(String(call?.[0])).toBe("/api/clients/client-1");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      name: "Beta Foods",
      prefecture: "千葉県",
      municipality: "勝浦市",
      industry: "食品",
      employeeBand: "1-10",
    });
  });

  it("keeps the form and the stored name and shows an error when saving is refused", async () => {
    installFetchRouter(clientRoutes({ "PUT /api/clients/client-1": jsonResponse({ error: "forbidden" }, 403) }));
    openClient();
    fireEvent.click(await screen.findByRole("button", { name: "編集" }));
    fireEvent.change(screen.getByRole("textbox", { name: "顧問先名" }), { target: { value: "Beta Foods" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(await screen.findByTestId("error-state")).toBeTruthy();
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Alpha Foods" })).toBeTruthy();
  });

  it("renders an empty employee state and an error state for a missing client", async () => {
    installFetchRouter(clientRoutes({ "GET /api/employees?clientId=client-1&limit=50&offset=0": jsonResponse({ employees: [], total: 0 }) }));
    openClient("?tab=employees");
    expect(await screen.findByTestId("empty-state")).toBeTruthy();
    cleanup();

    installFetchRouter({ "GET /api/clients/missing": jsonResponse({ error: "client_not_found" }, 404) });
    window.history.pushState({}, "", "/admin/clients/missing");
    render(<ClientDetailPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });
});

describe("GrantCandidateListPage", () => {
  it("loads all office-visible candidates without a client query in the default deployment mode", async () => {
    window.history.pushState({}, "", "/admin/grants");
    const fetchMock = installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": jsonResponse({ grantCourses: [], total: 0 }),
      "GET /api/grant-candidates": jsonResponse({
        candidates: [
          {
            id: "candidate-a",
            clientId: "client-a",
            clientName: "Alpha Foods",
            courseName: "両立支援等助成金",
            sourceUrl: "https://example.com/a",
            requirementCount: 1,
            confirmedRequirementCount: 1,
            unconfirmedRequirementCount: 0,
            basis: [],
          },
          {
            id: "candidate-b",
            clientId: "client-b",
            clientName: "Beta Foods",
            courseName: "両立支援等助成金",
            sourceUrl: "https://example.com/b",
            requirementCount: 1,
            confirmedRequirementCount: 1,
            unconfirmedRequirementCount: 0,
            basis: [],
          },
        ],
      }),
    });
    render(<GrantCandidateListPage />);
    expect(await screen.findByText("Alpha Foods")).toBeTruthy();
    expect(screen.getByText("Beta Foods")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/grant-candidates", expect.anything());
  });

  it("lists real grant courses with search and pagination without fabricating a client", async () => {
    window.history.pushState({}, "", "/admin/grants");
    const fetchMock = installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": jsonResponse({
        grantCourses: [{ id: "course-1", name: "キャリアアップ助成金", sourceUrl: "https://www.mhlw.go.jp/course" }],
        total: 51,
      }),
      "GET /api/grant-courses?q=career&limit=50&offset=0": jsonResponse({
        grantCourses: [{ id: "course-1", name: "キャリアアップ助成金", sourceUrl: "https://www.mhlw.go.jp/course" }],
        total: 51,
      }),
      "GET /api/grant-courses?q=career&limit=50&offset=50": jsonResponse({ grantCourses: [], total: 51 }),
    });
    render(<GrantCandidateListPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "コース" }));
    expect(await screen.findByText("キャリアアップ助成金")).toBeTruthy();
    expect(screen.getByRole("link", { name: "キャリアアップ助成金" }).getAttribute("href")).toBe("https://www.mhlw.go.jp/course");
    expect(fetchMock).toHaveBeenCalledWith("/api/grant-courses?limit=50&offset=0", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/grant-candidates"), expect.anything());

    fireEvent.change(screen.getByRole("textbox", { name: "検索" }), { target: { value: "career" } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/grant-courses?q=career&limit=50&offset=0", expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: "次へ" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/grant-courses?q=career&limit=50&offset=50", expect.anything()));
  });

  it("renders loading, empty, and error states", async () => {
    window.history.pushState({}, "", "/admin/grants");
    installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": () => new Promise<Response>(() => {}),
      "GET /api/grant-candidates": () => new Promise<Response>(() => {}),
    });
    render(<GrantCandidateListPage />);
    expect(screen.getByTestId("loading-state")).toBeTruthy();

    cleanup();
    installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": jsonResponse({ grantCourses: [], total: 0 }),
      "GET /api/grant-candidates": () => jsonResponse({ candidates: [] }),
    });
    render(<GrantCandidateListPage />);
    expect((await screen.findAllByRole("columnheader")).map((header) => header.textContent)).toEqual(["顧問先 / 助成金", "顧問先の事実", "未確認の要件 (件)"]);

    cleanup();
    installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": jsonResponse({ grantCourses: [], total: 0 }),
      "GET /api/grant-candidates": () => jsonResponse({ error: "unavailable" }, 503),
    });
    render(<GrantCandidateListPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();

    cleanup();
    const fetchMock = installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": jsonResponse({ grantCourses: [], total: 0 }),
      "GET /api/grant-candidates?clientId=client-9": jsonResponse({
        candidates: [
          {
            id: "candidate-9",
            clientId: "client-9",
            courseName: "キャリアアップ助成金",
            sourceUrl: "https://www.mhlw.go.jp/course",
            requirementCount: 3,
            confirmedRequirementCount: 1,
            unconfirmedRequirementCount: 2,
            basis: ["有期雇用の従業員あり"],
          },
        ],
      }),
      "POST /api/grant-candidates/generate": jsonResponse({ candidates: [] }),
    });
    window.history.pushState({}, "", "/admin/grants?clientId=client-9");
    render(<GrantCandidateListPage />);
    expect(await screen.findByText("有期雇用の従業員あり")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByRole("link", { name: /https:\/\/www\.mhlw\.go\.jp\/course/ })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/grant-candidates?clientId=client-9", expect.anything());
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("client-1"), expect.anything());
    cleanup();
    const generationFetchMock = installFetchRouter({
      "GET /api/grant-courses?limit=50&offset=0": jsonResponse({ grantCourses: [], total: 0 }),
      "GET /api/grant-candidates?clientId=client-9": jsonResponse({ candidates: [] }),
      "POST /api/grant-candidates/generate": jsonResponse({ candidates: [] }),
    });
    window.history.pushState({}, "", "/admin/grants?clientId=client-9");
    render(<GrantCandidateListPage />);
    fireEvent.click(await screen.findByRole("button", { name: "候補を作成" }));
    await waitFor(() =>
      expect(generationFetchMock).toHaveBeenCalledWith(
        "/api/grant-candidates/generate",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ clientId: "client-9" }) }),
      ),
    );
  });
});

describe("EvidenceListPage", () => {
  it("lists law evidence, carries search state, and opens selected article detail", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/evidence?q=leave&kind=law&limit=50&offset=0": jsonResponse({
        evidence: [
          {
            id: "evidence-1",
            kind: "law",
            title: "労働基準法",
            locator: "第32条",
            sourceUrl: "https://laws.e-gov.go.jp/article/322AC0000000049",
            sourceVersion: "current",
            effectiveOn: "2026-01-01",
            excerpt: "使用者は、労働者に休憩時間を除き…",
          },
        ],
        total: 1,
      }),
      "GET /api/evidence/evidence-1": jsonResponse({
        evidence: {
          id: "evidence-1",
          kind: "law",
          title: "労働基準法",
          locator: "第32条",
          sourceUrl: "https://laws.e-gov.go.jp/article/322AC0000000049",
          sourceVersion: "current",
          effectiveOn: "2026-01-01",
          body: "使用者は、労働者に休憩時間を除き、一週間について四十時間を超えて…",
        },
      }),
    });
    render(<EvidenceListPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "根拠を検索" }), { target: { value: "leave" } });
    expect(await screen.findByText("労働基準法")).toBeTruthy();
    expect(screen.getByText("第32条")).toBeTruthy();
    fireEvent.click(screen.getByTestId("row"));
    expect(await screen.findByText(/一週間について四十時間/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/evidence/evidence-1", expect.anything());
    expect(window.location.search).toContain("q=leave");
    expect(window.location.search).toContain("selected=evidence-1");
  });

  it("numbers law entries with a first-sentence excerpt and URL link, lists guidance last without a number, and hides paging", async () => {
    installFetchRouter({
      "GET /api/evidence?limit=50&offset=0": jsonResponse({
        evidence: [
          { id: "guidance-1", kind: "guidance", title: "手引き資料", locator: null, sourceUrl: "https://example.com/guidance", body: "手引き本文。" },
          {
            id: "law-1",
            kind: "law",
            title: "労働基準法",
            locator: "第32条",
            sourceUrl: "https://example.com/law-1",
            body: "使用者（以下「甲」という。）は、労働させてはならない。二文目。",
          },
          { id: "law-2", kind: "law", title: "労働契約法", locator: "第5条", sourceUrl: "https://example.com/law-2", body: "配慮するものとする。" },
        ],
        total: 50,
      }),
    });
    window.history.pushState({}, "", "/admin/evidence");
    render(<EvidenceListPage />);
    expect(await screen.findByRole("link", { name: "https://example.com/law-1" })).toHaveAttribute("href", "https://example.com/law-1");
    for (const expected of ["[1]労働基準法第32条", "[2]労働契約法第5条", "使用者（以下「甲」という。）は、労働させてはならない。…"])
      expect(pageText()).toContain(expected);
    expect(pageText()).not.toContain("二文目。");
    expect(pageText()).not.toContain("[3]");
    const guidance = screen.getByRole("link", { name: "手引き資料" });
    expect(guidance).toHaveAttribute("href", "https://example.com/guidance");
    expect(guidance.closest("li")?.textContent).toBe("手引き資料");
    expect(screen.getByRole("link", { name: "https://example.com/law-2" }).compareDocumentPosition(guidance) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("button", { name: "前へ" })).toBeNull();
    expect(screen.queryByRole("button", { name: "次へ" })).toBeNull();
  });

  it("offers paging when more than one page of evidence exists", async () => {
    installFetchRouter({ "GET /api/evidence?limit=50&offset=0": jsonResponse({ evidence: [], total: 51 }) });
    window.history.pushState({}, "", "/admin/evidence");
    render(<EvidenceListPage />);
    expect(await screen.findByRole("button", { name: "次へ" })).toBeTruthy();
  });

  it("renders loading, empty, and error states", async () => {
    installFetchRouter({ "GET /api/evidence?kind=law&limit=50&offset=0": new Promise<Response>(() => {}) as unknown as Response });
    render(<EvidenceListPage />);
    expect(screen.getByTestId("loading-state")).toBeTruthy();

    installFetchRouter({ "GET /api/evidence?kind=law&limit=50&offset=0": jsonResponse({ evidence: [], total: 0 }) });
    render(<EvidenceListPage />);
    expect(await screen.findByTestId("empty-state")).toBeTruthy();

    installFetchRouter({ "GET /api/evidence?kind=law&limit=50&offset=0": jsonResponse({ error: "unavailable" }, 503) });
    render(<EvidenceListPage />);
    expect(await screen.findByTestId("error-state")).toBeTruthy();
  });
});

describe("Procedure list approved contract", () => {
  it("uses labeled filters and renders the approved list columns", async () => {
    const fetchMock = installFetchRouter({
      "GET /api/procedures?kind=social_insurance_acquisition&status=drafted&dueWithin=7&limit=50&offset=0": jsonResponse({
        procedures: [
          {
            id: "procedure-1",
            clientId: "client-1",
            clientName: "Alpha Foods",
            employeeId: "employee-1",
            employeeName: "山田太郎",
            kind: "social_insurance_acquisition",
            status: "drafted",
            dueOn: "2026-12-28",
            eventDate: "2026-12-01",
            createdAt: "2026-12-01T00:00:00Z",
          },
        ],
        total: 1,
      }),
    });
    render(<ProcedureListPage />);
    fireEvent.change(await screen.findByRole("combobox", { name: "種別" }), { target: { value: "social_insurance_acquisition" } });
    fireEvent.change(screen.getByRole("combobox", { name: "状態" }), { target: { value: "drafted" } });
    fireEvent.change(screen.getByRole("combobox", { name: "期限" }), { target: { value: "7" } });
    expect(await screen.findByRole("link", { name: "健康保険・厚生年金 資格取得届" })).toHaveAttribute(
      "href",
      "/admin/procedures/procedure-1?clientId=client-1",
    );
    expect(screen.getAllByText("Alpha Foods").length).toBeGreaterThan(0);
    expect(screen.getAllByText("山田太郎").length).toBeGreaterThan(0);
    expect(screen.getByText("2026/12/28")).toBeTruthy();
    expect(screen.getAllByText("AI が作成済み").length).toBeGreaterThan(0);
    expect(screen.queryByRole("textbox", { name: "検索" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/procedures?kind=social_insurance_acquisition&status=drafted&dueWithin=7&limit=50&offset=0", expect.anything());
  });
});
