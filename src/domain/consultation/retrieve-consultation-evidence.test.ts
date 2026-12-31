import { describe, expect, it, vi } from "vitest";
import type { ArticleProposal, ProposedArticle } from "./article-proposal";
import { consultationEvidenceQuery } from "./consultation-evidence-query";
import { type ConsultationEvidenceRetrievalPorts, retrieveConsultationEvidence } from "./retrieve-consultation-evidence";

type EvidenceRow = { id: string; title: string };

const input = { subject: "相談", body: "本文" };
const articles: ProposedArticle[] = [{ lawTitle: "労働基準法", locator: "第32条" }];
const proposal: ArticleProposal = { articles };
const fullTextRows: EvidenceRow[] = [
  { id: "b", title: "全文" },
  { id: "a", title: "全文重複" },
];
const articleRows: EvidenceRow[] = [{ id: "a", title: "条文" }];

describe("retrieveConsultationEvidence", () => {
  it.each([
    {
      name: "merges article rows first and removes duplicate ids",
      proposed: proposal,
      findEvidenceByArticles: vi.fn().mockResolvedValue(articleRows),
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      expectedEvidence: ["a", "b"],
      expectedProposal: proposal,
      expectedFailure: null,
      expectLookup: true,
    },
    {
      name: "uses full-text rows when there are no proposals",
      proposed: { articles: [] },
      findEvidenceByArticles: vi.fn(),
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      expectedEvidence: ["b", "a"],
      expectedProposal: { articles: [] },
      expectedFailure: null,
      expectLookup: false,
    },
    {
      name: "falls back to full-text rows when proposing fails",
      proposed: null,
      findEvidenceByArticles: vi.fn(),
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      expectedEvidence: ["b", "a"],
      expectedProposal: null,
      expectedFailure: "model unavailable",
      expectLookup: false,
      proposeArticles: vi.fn().mockRejectedValue(new Error("model unavailable")),
    },
    {
      name: "falls back to full-text rows when article lookup fails",
      proposed: proposal,
      findEvidenceByArticles: vi.fn().mockRejectedValue(new Error("lookup failed")),
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      expectedEvidence: ["b", "a"],
      expectedProposal: null,
      expectedFailure: "lookup failed",
      expectLookup: true,
    },
  ])(
    "$name",
    async ({ proposed, findEvidenceByArticles, searchFullText, expectedEvidence, expectedProposal, expectedFailure, expectLookup, proposeArticles }) => {
      const ports: ConsultationEvidenceRetrievalPorts<EvidenceRow> = {
        searchFullText,
        findEvidenceByArticles,
        proposeArticles: proposeArticles ?? vi.fn().mockResolvedValue(proposed),
      };
      const result = await retrieveConsultationEvidence(input, ports);
      expect(result.evidence.map((row) => row.id)).toEqual(expectedEvidence);
      expect(result.proposal).toEqual(expectedProposal);
      expect(result.proposalFailureMessage).toContain(expectedFailure ?? "");
      expect(searchFullText).toHaveBeenCalledWith(consultationEvidenceQuery(input));
      if (expectLookup) expect(findEvidenceByArticles).toHaveBeenCalledWith(articles);
      else expect(findEvidenceByArticles).not.toHaveBeenCalled();
    },
  );

  it("propagates full-text search failures", async () => {
    const error = new Error("search failed");
    const ports: ConsultationEvidenceRetrievalPorts<EvidenceRow> = {
      searchFullText: vi.fn().mockRejectedValue(error),
      findEvidenceByArticles: vi.fn(),
      proposeArticles: vi.fn().mockResolvedValue(proposal),
    };
    await expect(retrieveConsultationEvidence(input, ports)).rejects.toBe(error);
  });

  it("keeps a successful proposal when article lookup fails", async () => {
    const successfulProposal: ArticleProposal = { ...proposal, inputTokens: 1000, outputTokens: 50 };
    const ports: ConsultationEvidenceRetrievalPorts<EvidenceRow> = {
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      findEvidenceByArticles: vi.fn().mockRejectedValue(new Error("lookup failed after proposal")),
      proposeArticles: vi.fn().mockResolvedValue(successfulProposal),
    };
    await expect(retrieveConsultationEvidence(input, ports)).resolves.toMatchObject({
      proposal: successfulProposal,
      proposalFailureMessage: "lookup failed after proposal",
    });
  });

  it("does not keep a proposal without numeric tokens when article lookup fails", async () => {
    const successfulProposal: ArticleProposal = { ...proposal };
    const ports: ConsultationEvidenceRetrievalPorts<EvidenceRow> = {
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      findEvidenceByArticles: vi.fn().mockRejectedValue(new Error("lookup failed after proposal")),
      proposeArticles: vi.fn().mockResolvedValue(successfulProposal),
    };
    await expect(retrieveConsultationEvidence(input, ports)).resolves.toMatchObject({
      proposal: null,
      proposalFailureMessage: "lookup failed after proposal",
    });
  });

  it("keeps token usage when article proposing fails after a paid call", async () => {
    const proposalFailure = Object.assign(new Error("response was not parseable"), { inputTokens: 1000, outputTokens: 50 });
    const ports: ConsultationEvidenceRetrievalPorts<EvidenceRow> = {
      searchFullText: vi.fn().mockResolvedValue(fullTextRows),
      findEvidenceByArticles: vi.fn(),
      proposeArticles: vi.fn().mockRejectedValue(proposalFailure),
    };
    await expect(retrieveConsultationEvidence(input, ports)).resolves.toMatchObject({
      proposal: { articles: [], inputTokens: 1000, outputTokens: 50 },
      proposalFailureMessage: "response was not parseable",
    });
  });
});
