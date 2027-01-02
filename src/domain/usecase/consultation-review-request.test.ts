import { describe, expect, it, vi } from "vitest";
import { consultationReviewRequest } from "./consultation-review-request";

const consultation = { id: "consultation-1", clientId: "client-1", subject: "相談", status: "needs_review", createdAt: "now" };

describe("consultationReviewRequest", () => {
  it.each([
    { noticeVersion: "v1", expected: { outcome: "consent_required" } },
    { noticeVersion: "v4", expected: { outcome: "requested", consultationId: "consultation-1" } },
  ])("handles consent version $noticeVersion", async ({ noticeVersion, expected }) => {
    const result = await consultationReviewRequest(
      { consultationId: "consultation-1", clientId: "client-1", timestamp: "now" },
      {
        repository: { find: vi.fn().mockResolvedValue(consultation), requestReview: vi.fn() } as never,
        consent: { findLatest: vi.fn().mockResolvedValue({ clientId: "client-1", noticeVersion, consentedBy: "client-1", consentedAt: "now" }), save: vi.fn() },
        noticeVersion: "v4",
      },
    );
    expect(result).toEqual(expected);
  });
});
