import { describe, expect, it, vi } from "vitest";
import { UNWRITTEN_ANSWER_BODY } from "../consultation/unwritten-answer-body";
import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
import { consultationApprove } from "./consultation-approve";

const input = { consultationId: "consultation-1", clientId: "client-1", timestamp: "2026-12-30T00:00:00.000Z", approvedBy: "office-user" };

function repository(answerBody: string | null, clientId = "client-1") {
  return {
    find: vi.fn().mockResolvedValue({ id: input.consultationId, clientId, subject: "相談", status: "needs_review", createdAt: input.timestamp }),
    findAnswer: vi.fn().mockResolvedValue(answerBody === null ? null : { body: answerBody, confidence: 0, disposition: "needs_review", approvedBy: null }),
    approve: vi.fn().mockResolvedValue(undefined),
  } as unknown as ConsultationRepository;
}

describe("consultationApprove", () => {
  it("exports the shared unwritten answer body", () => {
    expect(UNWRITTEN_ANSWER_BODY).toBe("確認が必要です。");
  });

  it("does not approve the fixed unwritten-answer placeholder", async () => {
    const repo = repository(UNWRITTEN_ANSWER_BODY);
    const result = await consultationApprove(input, { repository: repo });
    expect(result).toEqual({ outcome: "answer_not_written" });
    expect(repo.approve).not.toHaveBeenCalled();
  });

  it.each(["社労士が記載した回答です。", "AI が作成した回答案です。"])("approves a written answer: %s", async (body) => {
    const repo = repository(body);
    const result = await consultationApprove(input, { repository: repo });
    expect(result).toEqual({ outcome: "approved", consultationId: input.consultationId });
    expect(repo.approve).toHaveBeenCalledWith(input.consultationId, input.timestamp, input.approvedBy);
  });

  it("preserves not_found when the consultation does not exist", async () => {
    const repo = repository("記載済み");
    vi.mocked(repo.find).mockResolvedValue(null);
    expect(await consultationApprove(input, { repository: repo })).toEqual({ outcome: "not_found" });
    expect(repo.approve).not.toHaveBeenCalled();
  });

  it("preserves forbidden when the client does not match", async () => {
    const repo = repository("記載済み", "client-2");
    expect(await consultationApprove(input, { repository: repo })).toEqual({ outcome: "forbidden" });
    expect(repo.approve).not.toHaveBeenCalled();
  });
});
