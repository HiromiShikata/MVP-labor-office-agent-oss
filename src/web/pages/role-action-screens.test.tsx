import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoleOperation, RoleOperationGrant, RoleOperationVisibility } from "../../domain/role/role-operation";
import { SessionContext } from "../session/permissions";
import { ClientListPage } from "./client-list";
import { ConsultationDetailPage } from "./consultation-detail";
import { GrantCandidateListPage } from "./grant-candidate-list";
import { ProcedureListPage } from "./procedure-list";

afterEach(() => {
  vi.unstubAllGlobals();
});

const grant = (operation: RoleOperation, visibility: RoleOperationVisibility = "tenant"): RoleOperationGrant => ({ operation, visibility });

function open(path: string, routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const pathname = new URL(String(input), "http://localhost").pathname;
    return new Response(JSON.stringify(routes[pathname] ?? { error: "not found" }), { status: pathname in routes ? 200 : 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  window.history.pushState({}, "", path);
  return fetchMock;
}

const renderAs = (operations: RoleOperationGrant[], page: React.ReactElement) =>
  render(<SessionContext.Provider value={{ role: null, operations }}>{page}</SessionContext.Provider>);

describe("client registration button", () => {
  it.each([
    ["client-and-employee-register tenant", [grant("client-and-employee-register")], true],
    ["client-and-employee-register viewable", [grant("client-and-employee-register", "viewable-organizations")], false],
    ["another operation", [grant("consultation-view")], false],
  ])("with %s is shown: %#", async (_name, operations, visible) => {
    open("/admin/clients", { "/api/clients": { clients: [], total: 0 } });
    renderAs(operations, <ClientListPage />);
    await screen.findByText(/顧問先はありません/);
    expect(screen.queryByRole("button", { name: "顧問先を追加" }) !== null).toBe(visible);
  });
});

describe("subsidy candidate generate button", () => {
  it.each([
    ["subsidy-candidate-view-update", [grant("subsidy-candidate-view-update", "viewable-organizations")], true],
    ["another operation", [grant("consultation-view")], false],
  ])("with %s is shown: %#", async (_name, operations, visible) => {
    open("/admin/subsidies?clientId=client-1", {
      "/api/me": { role: "office", clientId: null },
      "/api/grant-candidates": { candidates: [] },
      "/api/grant-courses": { courses: [] },
    });
    renderAs(operations, <GrantCandidateListPage />);
    await screen.findByText("助成金の候補はありません");
    expect(screen.queryByRole("button", { name: "候補を作成" }) !== null).toBe(visible);
  });
});

describe("procedure bulk approve", () => {
  it.each([
    ["procedure-approve", [grant("procedure-approve", "viewable-organizations")], true],
    ["procedure-draft-edit only", [grant("procedure-draft-edit")], false],
  ])("with %s is shown: %#", async (_name, operations, visible) => {
    open("/admin/procedures", { "/api/procedures": { procedures: [], total: 0 } });
    renderAs(operations, <ProcedureListPage />);
    await screen.findByTestId("empty-state");
    expect(screen.queryByRole("button", { name: "一括承認" }) !== null).toBe(visible);
  });
});

function openDetail(operations: RoleOperationGrant[]) {
  const fetchMock = open("/admin/consultations/c1?clientId=client-1", {
    "/api/me": { role: "office", clientId: null },
    "/api/consultations/c1": {
      consultation: {
        id: "c1",
        clientId: "client-1",
        subject: "leave policy",
        status: "needs_review",
        answer: { body: "answer body", confidence: 0.9, citations: [] },
      },
    },
    "/api/agent-runs": { agentRuns: [], total: 0 },
  });
  renderAs(operations, <ConsultationDetailPage />);
  return fetchMock;
}

describe("consultation detail actions", () => {
  it.each([
    ["answer-approve-reply", [grant("consultation-view"), grant("answer-approve-reply")], true, false],
    ["answer-draft-edit", [grant("consultation-view"), grant("answer-draft-edit")], false, true],
    ["consultation-view only", [grant("consultation-view")], false, false],
  ])("with %s shows approve and edit: %#", async (_name, operations, approve, edit) => {
    openDetail(operations);
    await screen.findByRole("heading", { level: 1, name: "leave policy" });
    expect(screen.queryByRole("button", { name: "承認して返信" }) !== null).toBe(approve);
    expect(screen.queryByRole("button", { name: "編集" }) !== null).toBe(edit);
  });

  it("shows the AI run records tab with ai-usage-record-view", async () => {
    openDetail([grant("consultation-view"), grant("ai-usage-record-view")]);
    await screen.findByRole("heading", { level: 1, name: "leave policy" });
    fireEvent.click(screen.getByRole("tab", { name: /実行記録/ }));
    expect(screen.getByRole("heading", { name: "AI の実行記録" })).toBeTruthy();
  });

  it("opens the consultation without the AI run records tab or request when ai-usage-record-view is not held", async () => {
    const fetchMock = openDetail([grant("consultation-view")]);
    expect(await screen.findByRole("heading", { level: 1, name: "leave policy" })).toBeTruthy();
    expect(screen.getByText("answer body")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /実行記録/ })).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).startsWith("/api/agent-runs"))).toBe(false);
  });
});
