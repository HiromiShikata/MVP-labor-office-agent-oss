import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManageAgentRunsPage } from "./manage-agent-runs";

async function openAgentRuns(run: { task: string; model: string; createdAt: string }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const pathname = new URL(String(input), "http://localhost").pathname;
      const found = pathname === "/api/agent-runs";
      const body = found
        ? { agentRuns: [{ id: "run-1", consultationId: "c1", procedureCaseId: null, confidence: null, decision: "human_edit", ...run }], total: 1 }
        : { error: "not found" };
      return new Response(JSON.stringify(body), { status: found ? 200 : 404, headers: { "content-type": "application/json" } });
    }),
  );
  window.history.pushState({}, "", "/manage/agent-runs");
  render(<ManageAgentRunsPage />);
  return screen.findByTestId("row");
}

describe("AI usage records page", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not show the office model of a human edit run", async () => {
    const row = await openAgentRuns({ task: "human_edit", model: "office", createdAt: "2026-12-29T01:00:00.000Z" });

    expect(row.textContent).not.toContain("office");
  });

  it.each(["UTC", "America/New_York"])("shows the date and time in Japan time when the browser time zone is %s", async (timeZone) => {
    vi.stubEnv("TZ", timeZone);
    expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(timeZone);

    const row = await openAgentRuns({ task: "consultation", model: "@cf/meta/llama", createdAt: "2026-12-29T15:30:00.000Z" });

    expect(row.textContent).toContain("2026/12/30 00:30");
  });
});
