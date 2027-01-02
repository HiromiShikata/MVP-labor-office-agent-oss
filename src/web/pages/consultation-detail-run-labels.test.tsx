import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConsultationDetailPage } from "./consultation-detail";

async function openRunsTab(run: { task: string; decision: string }) {
  const routes: Record<string, unknown> = {
    "/api/me": { role: "Owner", clientId: null },
    "/api/consultations/c1": {
      consultation: { id: "c1", clientId: "client-1", subject: "leave policy", status: "needs_review", answer: { body: "answer body", citations: [] } },
    },
    "/api/agent-runs": { agentRuns: [{ id: "run-1", confidence: 0.72, createdAt: "2026-12-29T01:00:00.000Z", ...run }], total: 1 },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      return new Response(JSON.stringify(routes[pathname] ?? { error: "not found" }), {
        status: pathname in routes ? 200 : 404,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  window.history.pushState({}, "", "/admin/consultations/c1?clientId=client-1");
  render(<ConsultationDetailPage />);
  fireEvent.click(await screen.findByRole("tab", { name: "AI の実行記録" }));
  return screen.getByRole("heading", { level: 2, name: "AI の実行記録" }).parentElement as HTMLElement;
}

describe("Consultation detail AI run records", () => {
  it("labels a consultation run that needs review in Japanese", async () => {
    const records = await openRunsTab({ task: "consultation", decision: "needs_review" });

    expect(records.textContent).toContain("AI の回答案");
    expect(records.textContent).toContain("要確認");
    expect(records.textContent).not.toContain("consultation");
    expect(records.textContent).not.toContain("needs_review");
  });

  it("labels a human edit run in Japanese", async () => {
    const records = await openRunsTab({ task: "human_edit", decision: "human_edit" });

    expect(records.textContent).toContain("社労士による編集");
    expect(records.textContent).toContain("修正済み");
    expect(records.textContent).not.toContain("human_edit");
  });
});
