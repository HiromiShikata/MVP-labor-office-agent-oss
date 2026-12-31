import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConsultationDetailPage } from "./consultation-detail";
import { ConsultationListPage } from "./consultation-list";
import { GrantCandidateListPage } from "./grant-candidate-list";
import { ProcedureListPage } from "./procedure-list";

const owner = { role: "Owner", clientId: null };
const office = { role: "office", clientId: null };

function open(path: string, routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const pathname = new URL(String(input), "http://localhost").pathname;
    return new Response(JSON.stringify(routes[pathname] ?? { error: "not found" }), {
      status: pathname in routes ? 200 : 404,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  window.history.pushState({}, "", path);
  return fetchMock;
}

function openDetail(status: string) {
  open("/admin/consultations/c1?clientId=client-1", {
    "/api/me": owner,
    "/api/consultations/c1": {
      consultation: {
        id: "c1",
        clientId: "client-1",
        clientName: "Alpha Foods",
        subject: "leave policy",
        topic: "leave topic",
        status,
        answer: {
          body: "answer body",
          confidence: 0.91,
          citations: [{ evidenceId: "e1", title: "Law 1", locator: "article 1", sourceUrl: "https://example.com/law", body: "Evidence body text" }],
        },
      },
    },
    "/api/agent-runs": { agentRuns: [], total: 0 },
  });
  render(<ConsultationDetailPage />);
  return screen.findByRole("heading", { level: 1, name: "leave policy" });
}

describe("Owner consultation detail", () => {
  it("sends the consultation clientId when approving and shows a short error when approval fails", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = new URL(String(input), "http://localhost");
      if (requestUrl.pathname === "/api/me") return new Response(JSON.stringify(owner), { headers: { "content-type": "application/json" } });
      if (requestUrl.pathname === "/api/consultations/c1")
        return new Response(JSON.stringify({ consultation: { id: "c1", clientId: "client-1", subject: "相談", question: "質問", status: "needs_review" } }), {
          headers: { "content-type": "application/json" },
        });
      if (requestUrl.pathname === "/api/agent-runs")
        return new Response(JSON.stringify({ agentRuns: [] }), { headers: { "content-type": "application/json" } });
      if (init?.method === "POST")
        return new Response(JSON.stringify({ error: "client_id_required" }), { status: 400, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/consultations/c1?clientId=client-1");
    render(<ConsultationDetailPage />);
    fireEvent.click(await screen.findByRole("button", { name: "承認して返信" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/consultations/c1/approve?clientId=client-1", expect.objectContaining({ method: "POST" })));
    expect(await screen.findByText(/承認.*できません|返信.*できません/)).toBeTruthy();
  });

  it("keeps the consultation visible when the AI-run request is forbidden", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const pathname = new URL(String(input), "http://localhost").pathname;
        if (pathname === "/api/me") return new Response(JSON.stringify(owner), { headers: { "content-type": "application/json" } });
        if (pathname === "/api/agent-runs") return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
        return new Response(JSON.stringify({ consultation: { id: "c1", subject: "相談", question: "質問", status: "needs_review" } }), {
          headers: { "content-type": "application/json" },
        });
      }),
    );
    window.history.pushState({}, "", "/admin/consultations/c1?clientId=client-1");
    render(<ConsultationDetailPage />);
    expect(await screen.findByRole("heading", { name: "相談" })).toBeTruthy();
    expect(screen.queryByText("AI の実行記録")).toBeNull();
  });

  it.each([
    ["needs_review", true],
    ["auto_answered", true],
    ["replied", false],
  ])("shows the edit button for %s: %s", async (status, visible) => {
    await openDetail(status);
    if (visible) expect(await screen.findByRole("button", { name: "編集" })).toBeTruthy();
    else expect(screen.queryByRole("button", { name: "編集" })).toBeNull();
  });

  it("labels an auto_answered consultation as answered by AI", async () => {
    await openDetail("auto_answered");
    expect(screen.getByText("AI が自動回答済み")).toBeTruthy();
  });

  it("shows client name and confidence without the topic in the meta line", async () => {
    await openDetail("needs_review");
    expect(screen.getByText("Alpha Foods · 確信度 91%")).toBeTruthy();
  });

  it("heads each evidence card with number, title and locator and shows the body", async () => {
    await openDetail("needs_review");
    expect(screen.getByRole("heading", { name: "[1] Law 1 article 1" })).toBeTruthy();
    expect(screen.getByText("Evidence body text…")).toBeTruthy();
  });
});

describe("grant candidate page without clientId", () => {
  const routes = {
    "/api/grant-candidates": {
      candidates: [
        {
          id: "g1",
          clientId: "client-1",
          clientName: "Alpha Foods",
          courseName: "Candidate course",
          sourceUrl: "https://example.com/candidate",
          requirementCount: 8,
          confirmedRequirementCount: 1,
          unconfirmedRequirementCount: 7,
          basis: ["employment fact"],
        },
      ],
    },
    "/api/grant-courses": { grantCourses: [{ id: "course-2", name: "Listed course", sourceUrl: "https://example.com/listed" }], total: 1 },
  };

  it("shows the candidate table as the first tab and courses in the second for an Owner", async () => {
    open("/admin/grant-candidates", { ...routes, "/api/me": owner });
    render(<GrantCandidateListPage />);
    const row = await screen.findByRole("row", { name: /Alpha Foods/ });
    for (const text of ["Alpha Foods", "employment fact", "7"]) expect(within(row).getByText(text)).toBeTruthy();
    expect(row.textContent).toContain("Candidate course");
    const tabs = screen.getAllByRole("tab");
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    fireEvent.click(tabs[1] as HTMLElement);
    expect(await screen.findByText("Listed course")).toBeTruthy();
  });

  it("requests and lists all grant candidates for an office principal", async () => {
    const fetchMock = open("/admin/grant-candidates", { ...routes, "/api/me": office });
    render(<GrantCandidateListPage />);
    const row = await screen.findByRole("row", { name: /Alpha Foods/ });
    expect(within(row).getByText("Candidate course")).toBeTruthy();
    expect(fetchMock.mock.calls.map(([input]) => String(input)).filter((url) => /\/api\/grant-candidates(\?|$)/.test(url))).toEqual(["/api/grant-candidates"]);
  });

  it("requests candidates for a custom role with no clientId and shows the empty state on 403", async () => {
    const fetchMock = open("/admin/grant-candidates", {
      "/api/me": { role: "custom-role", clientId: null },
      "/api/grant-candidates": { error: "forbidden" },
      "/api/grant-courses": routes["/api/grant-courses"],
    });
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      const status = pathname === "/api/grant-candidates" ? 403 : pathname in { "/api/me": 1, "/api/grant-courses": 1 } ? 200 : 404;
      return new Response(
        JSON.stringify(
          status === 403 ? { error: "forbidden" } : pathname === "/api/me" ? { role: "custom-role", clientId: null } : routes["/api/grant-courses"],
        ),
        {
          status,
          headers: { "content-type": "application/json" },
        },
      );
    });
    render(<GrantCandidateListPage />);
    expect(await screen.findByText("助成金の候補はありません")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([input]) => String(input) === "/api/grant-candidates")).toBe(true);
  });

  it("shows an error instead of an empty list when grant candidates fail to load", async () => {
    open("/admin/grant-candidates", { "/api/me": office, "/api/grant-courses": routes["/api/grant-courses"] });
    render(<GrantCandidateListPage />);
    expect(await screen.findByText("助成金候補を読み込めません")).toBeTruthy();
    expect(screen.queryByText("助成金の候補はありません")).toBeNull();
  });
});

describe("Owner procedure list", () => {
  it.each([
    ["drafted", "AI が作成済み"],
    ["collecting_info", "情報待ち"],
    ["submission_waiting", "承認済み・送信待ち"],
  ])("labels the employment insurance acquisition kind and the %s badge", async (status, badge) => {
    open("/admin/procedures", {
      "/api/me": owner,
      "/api/procedures": {
        procedures: [{ id: "p1", clientId: "client-1", clientName: "Alpha Foods", kind: "employment_insurance_acquisition", status, dueOn: "2027-01-10" }],
        total: 1,
      },
    });
    render(<ProcedureListPage />);
    const row = await screen.findByRole("row", { name: /Alpha Foods/ });
    expect(within(row).getByRole("link").textContent).toContain("雇用保険 資格取得届");
    expect(within(row).getAllByText(badge).length).toBeGreaterThan(0);
  });
});

describe("Owner procedure and grant candidate refresh", () => {
  it("refreshes the procedure list after bulk approval", async () => {
    let listCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/procedures" && init?.method !== "POST") {
        listCalls += 1;
        return new Response(
          JSON.stringify({
            procedures: listCalls === 1 ? [{ id: "p1", clientId: "client-1", kind: "drafted", status: "drafted" }] : [],
            total: listCalls === 1 ? 1 : 0,
          }),
          {
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (pathname === "/api/procedures/bulk-approve") return new Response(JSON.stringify({ updated: 1 }), { headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify(owner), { headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/procedures");
    render(<ProcedureListPage />);
    fireEvent.click(await screen.findByLabelText("draftedを選択"));
    fireEvent.click(screen.getByRole("button", { name: "一括承認" }));
    await waitFor(() => expect(listCalls).toBe(2));
    expect(await screen.findByText("手続きはありません")).toBeTruthy();
  });

  it("refreshes grant candidates after generation", async () => {
    let listCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      if (pathname === "/api/grant-courses")
        return new Response(JSON.stringify({ grantCourses: [], total: 0 }), { headers: { "content-type": "application/json" } });
      if (pathname === "/api/grant-candidates" && init?.method !== "POST") {
        listCalls += 1;
        return new Response(
          JSON.stringify({
            candidates:
              listCalls === 1
                ? []
                : [
                    {
                      id: "g1",
                      clientId: "client-1",
                      clientName: "Alpha Foods",
                      courseName: "Course",
                      sourceUrl: "/course",
                      requirementCount: 1,
                      confirmedRequirementCount: 1,
                      unconfirmedRequirementCount: 0,
                      basis: ["fact"],
                    },
                  ],
          }),
          { headers: { "content-type": "application/json" } },
        );
      }
      if (pathname === "/api/grant-candidates/generate")
        return new Response(JSON.stringify({ generated: 1 }), { headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ role: "Owner", clientId: null }), { headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.pushState({}, "", "/admin/grant-candidates?clientId=client-1");
    render(<GrantCandidateListPage />);
    fireEvent.click(await screen.findByRole("button", { name: "候補を作成" }));
    await waitFor(() => expect(listCalls).toBe(2));
    expect(await screen.findByText("Course")).toBeTruthy();
  });
});

describe("Owner consultation list", () => {
  it("links the row by subject even when a question is present", async () => {
    open("/admin/consultations", {
      "/api/me": owner,
      "/api/consultations": {
        consultations: [
          {
            id: "c1",
            clientId: "client-1",
            clientName: "Alpha Foods",
            subject: "Subject line",
            question: "Question body",
            status: "needs_review",
            createdAt: "2026-12-27T00:00:00.000Z",
            updatedAt: "2026-12-27T00:00:00.000Z",
            reasons: [],
          },
        ],
        total: 1,
        statusCounts: { needs_review: 1, auto_answered: 0, replied: 0 },
      },
    });
    render(<ConsultationListPage />);
    expect((await screen.findByRole("link", { name: /Subject line/ })).textContent).toContain("Subject line");
    expect(screen.queryByRole("link", { name: /Question body/ })).toBeNull();
  });
});
