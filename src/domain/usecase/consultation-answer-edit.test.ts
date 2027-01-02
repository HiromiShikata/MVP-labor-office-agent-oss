import { describe, expect, it, vi } from "vitest";
import { consultationAnswerEdit } from "./consultation-answer-edit";

const consultation = {
  id: "consultation-1",
  clientId: "client-1",
  subject: "相談",
  status: "needs_review",
  createdAt: "2026-12-22T00:00:00Z",
};

describe("consultationAnswerEdit", () => {
  it.each([
    { name: "empty", body: "   " },
    { name: "too long", body: "x".repeat(5001) },
  ])("rejects an $name body before writing", async ({ body }) => {
    const updateAnswerBody = vi.fn();
    const result = await consultationAnswerEdit({ consultationId: "consultation-1", body, createdAt: "2026-12-22T00:00:00Z" }, {
      repository: { find: vi.fn().mockResolvedValue(consultation), updateAnswerBody, createAgentRun: vi.fn() },
    } as never);
    expect(result).toEqual({ outcome: "invalid_body" });
    expect(updateAnswerBody).not.toHaveBeenCalled();
  });

  it("updates the answer and records a human edit run", async () => {
    const createAgentRun = vi.fn();
    const result = await consultationAnswerEdit({ consultationId: "consultation-1", body: "edited answer", createdAt: "2026-12-22T00:00:00Z" }, {
      repository: { find: vi.fn().mockResolvedValue(consultation), updateAnswerBody: vi.fn().mockResolvedValue(true), createAgentRun },
      createId: () => "run-human-edit",
    } as never);
    expect(result).toEqual({ outcome: "updated", consultationId: "consultation-1", body: "edited answer" });
    expect(createAgentRun).toHaveBeenCalledWith({
      id: "run-human-edit",
      consultationId: "consultation-1",
      evidenceIds: [],
      confidence: null,
      decision: "human_edit",
      model: "office",
      task: "human_edit",
      createdAt: "2026-12-22T00:00:00Z",
    });
  });

  it("does not overwrite an answer that was approved after the status was read", async () => {
    const createAgentRun = vi.fn();
    const updateAnswerBody = vi.fn().mockResolvedValue(false);
    const result = await consultationAnswerEdit({ consultationId: "consultation-1", body: "edited answer", createdAt: "2026-12-22T00:00:00Z" }, {
      repository: { find: vi.fn().mockResolvedValue(consultation), updateAnswerBody, createAgentRun },
      createId: () => "run-human-edit",
    } as never);
    expect(updateAnswerBody).toHaveBeenCalledWith("consultation-1", "edited answer");
    expect(result).toEqual({ outcome: "already_replied" });
    expect(createAgentRun).not.toHaveBeenCalled();
  });

  it.each([
    { name: "missing consultation", consultation: null, expected: { outcome: "not_found" } },
    { name: "replied consultation", consultation: { ...consultation, status: "replied" }, expected: { outcome: "already_replied" } },
  ])("returns the domain outcome for a $name", async ({ consultation: found, expected }) => {
    const result = await consultationAnswerEdit({ consultationId: "consultation-1", body: "edited answer", createdAt: "2026-12-22T00:00:00Z" }, {
      repository: { find: vi.fn().mockResolvedValue(found), updateAnswerBody: vi.fn(), createAgentRun: vi.fn() },
    } as never);
    expect(result).toEqual(expected);
  });
});
