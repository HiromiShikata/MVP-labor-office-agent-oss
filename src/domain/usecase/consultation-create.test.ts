import { describe, expect, it, vi } from "vitest";
import { convertTokensToNeurons, WORKERS_AI_FREE_DAILY_NEURONS } from "../ai/ai-daily-budget";
import { promptInputTokenBound } from "../ai/workers-ai-call-reservation";
import { CONSULTATION_MAX_INPUT_TOKENS, CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../ai/workers-ai-consultation-model";
import { CURRENT_NOTICE_VERSION } from "../consent/notice-version";
import type { ConsultationAnswer } from "../consultation/consultation-answer-generator";
import { buildConsultationAnswerPrompt } from "../consultation/consultation-answer-prompt";
import type { ConsultationCreatePorts } from "./consultation-create";
import { consultationCreate } from "./consultation-create";

const answer: ConsultationAnswer = {
  body: "回答",
  confidence: 0.95,
  citedEvidenceIds: ["e1", "e2"],
  hasContradiction: false,
  forbiddenCategories: [],
  inputTokens: 10,
  outputTokens: 20,
  model: WORKERS_AI_CONSULTATION_MODEL,
};
const answerNeurons = convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 10, outputTokens: 20 });

function memoryBudget(usedNeurons = 0) {
  const state = { used: usedNeurons };
  const reservations: number[] = [];
  const budget: ConsultationCreatePorts["budget"] = {
    findUsedNeurons: vi.fn(async () => state.used),
    recordUsedNeurons: vi.fn(async (_day: string, neurons: number) => {
      state.used += neurons;
    }),
    reserveNeurons: vi.fn(async (_day: string, neurons: number, limit: number) => {
      reservations.push(neurons);
      if (state.used + neurons > limit) return false;
      state.used += neurons;
      return true;
    }),
    findUsedAnthropicMicroUsd: vi.fn(async () => 0),
    recordUsedAnthropicMicroUsd: vi.fn(async () => undefined),
  };
  return { state, budget, reservations };
}

async function answerReservation(): Promise<number> {
  const { budget, reservations } = memoryBudget();
  await consultationCreate(input, ports({ budget }));
  return reservations[0];
}

function ports(overrides: Partial<ConsultationCreatePorts> = {}) {
  const repository: ConsultationCreatePorts["repository"] = {
    findEvidence: vi.fn(),
    findUsage: vi.fn(),
    recordUsage: vi.fn(),
    create: vi.fn(),
    createMessage: vi.fn(),
    createAnswer: vi.fn(),
    createAgentRun: vi.fn(),
    list: vi.fn(),
    find: vi.fn(),
    findAnswer: vi.fn(),
    findAgentEvidenceIds: vi.fn(),
    findEvidenceByIds: vi.fn(),
    approve: vi.fn(),
    requestReview: vi.fn(),
  };
  const evidence: ConsultationCreatePorts["evidence"] = {
    search: vi.fn().mockResolvedValue([
      { id: "e1", title: "法令", locator: "1", sourceUrl: "url", body: "本文" },
      { id: "e2", title: "通達", locator: null, sourceUrl: "url", body: "本文" },
    ]),
    findByIds: vi.fn(),
    findEvidenceByArticles: vi.fn(),
  };
  return {
    repository,
    evidence,
    budget: memoryBudget().budget,
    consent: {
      findLatest: vi.fn().mockResolvedValue({ clientId: "c1", noticeVersion: CURRENT_NOTICE_VERSION, consentedBy: "user", consentedAt: "now" }),
      save: vi.fn(),
    },
    generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate: vi.fn().mockResolvedValue(answer) },
    modelEvaluationRecord: { [WORKERS_AI_CONSULTATION_MODEL]: "passed" },
    createId: vi.fn().mockReturnValueOnce("consultation").mockReturnValue("generated"),
    timestamp: vi.fn().mockReturnValue("2026-12-20T00:00:00Z"),
    noticeVersion: CURRENT_NOTICE_VERSION,
    ...overrides,
  } as ConsultationCreatePorts & {
    generator: { model?: string; generate: ReturnType<typeof vi.fn> };
    evidence: { search: ReturnType<typeof vi.fn>; findByIds: ReturnType<typeof vi.fn>; findEvidenceByArticles: ReturnType<typeof vi.fn> };
    repository: { create: ReturnType<typeof vi.fn>; createMessage: ReturnType<typeof vi.fn>; createAnswer: ReturnType<typeof vi.fn> };
  };
}

const input = { clientId: "c1", subject: "相談", body: "本文" };

describe("consultationCreate", () => {
  it("retrieves evidence from proposed articles when an article proposer is configured", async () => {
    const taskPorts = ports({
      articleProposer: { propose: vi.fn().mockResolvedValue({ articles: [{ lawTitle: "労働基準法", locator: "第1条" }], inputTokens: 1, outputTokens: 1 }) },
    });
    taskPorts.evidence.findEvidenceByArticles.mockResolvedValue([
      { id: "article-evidence", title: "労働基準法", locator: "第1条", sourceUrl: "url", body: "本文" },
    ]);

    await consultationCreate(input, taskPorts);

    expect(taskPorts.evidence.findEvidenceByArticles).toHaveBeenCalledWith([{ lawTitle: "労働基準法", locator: "第1条" }]);
  });
  it("rejects every non-current notice version even if the configured version matches it", async () => {
    for (const version of ["v1", "v2", "v4", ""]) {
      const taskPorts = ports({
        noticeVersion: version,
        consent: { findLatest: vi.fn().mockResolvedValue({ clientId: "c1", noticeVersion: version, consentedBy: "user", consentedAt: "now" }), save: vi.fn() },
      });
      const result = await consultationCreate(input, taskPorts);
      expect(result, version).toEqual({ outcome: "consent_required" });
      expect(taskPorts.repository.create).not.toHaveBeenCalled();
      expect(taskPorts.evidence.search).not.toHaveBeenCalled();
    }
  });

  it("requires consent before searching evidence or generating an answer", async () => {
    const evidence: ConsultationCreatePorts["evidence"] = { search: vi.fn(), findByIds: vi.fn(), findEvidenceByArticles: vi.fn() };
    const generator: ConsultationCreatePorts["generator"] = { generate: vi.fn() };
    const result = await consultationCreate(input, ports({ consent: { findLatest: vi.fn().mockResolvedValue(null), save: vi.fn() }, evidence, generator }));
    expect(result).toEqual({ outcome: "consent_required" });
    expect(evidence.search).not.toHaveBeenCalled();
    expect(generator.generate).not.toHaveBeenCalled();
  });

  it("passes the consultation and retrieved evidence to the generator and auto-answers only from a passed model", async () => {
    const taskPorts = ports();
    const result = await consultationCreate(input, taskPorts);
    expect(taskPorts.evidence.search).toHaveBeenCalledWith("相談 本文");
    expect(taskPorts.generator.generate).toHaveBeenCalledWith(expect.objectContaining({ subject: "相談", body: "本文", evidence: expect.any(Array) }));
    expect(result).toMatchObject({ outcome: "created", disposition: "auto_answered", answer: { body: "回答", evidenceIds: ["e1", "e2"] } });
    expect(taskPorts.repository.create).toHaveBeenCalled();
    expect(taskPorts.repository.createAnswer).toHaveBeenCalled();
  });

  it("stores the answer body with the citation numbers shown under the evidence list instead of the internal evidence ids", async () => {
    const taskPorts = ports();
    taskPorts.evidence.search.mockResolvedValue([
      { id: "322AC0000000049-34-1", title: "労働基準法", locator: "第34条", sourceUrl: "url-34-1", body: "本文1" },
      { id: "322AC0000000049-34-3", title: "労働基準法", locator: "第34条", sourceUrl: "url-34-3", body: "本文3" },
    ]);
    taskPorts.generator.generate.mockResolvedValue({
      ...answer,
      body: "休憩は45分以上と定められています（証拠：322AC0000000049-34-1）。休憩の取り方も定められています（証拠: 322AC0000000049-34-3）。",
      citedEvidenceIds: ["322AC0000000049-34-1", "322AC0000000049-34-3"],
    });
    const result = await consultationCreate(input, taskPorts);
    const expectedBody = "休憩は45分以上と定められています[1]。休憩の取り方も定められています[2]。";
    expect(result).toMatchObject({
      outcome: "created",
      answer: { body: expectedBody, evidenceIds: ["322AC0000000049-34-1", "322AC0000000049-34-3"] },
      citations: [
        { evidenceId: "322AC0000000049-34-1", locator: "第34条", sourceUrl: "url-34-1" },
        { evidenceId: "322AC0000000049-34-3", locator: "第34条", sourceUrl: "url-34-3" },
      ],
    });
    expect(taskPorts.repository.createAnswer).toHaveBeenCalledWith(expect.objectContaining({ body: expectedBody }));
    expect(taskPorts.repository.createAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({ evidenceIds: ["322AC0000000049-34-1", "322AC0000000049-34-3"] }),
    );
  });

  it("records the generation usage in Neurons and leaves only the actual amount in the day's total", async () => {
    const { state, budget } = memoryBudget();
    await consultationCreate(input, ports({ budget }));
    expect(state.used).toBe(answerNeurons);
  });

  it("keeps the full reservation when a Workers AI answer has no token counts", async () => {
    const reservation = await answerReservation();
    const { state, budget } = memoryBudget();
    const taskPorts = ports({
      budget,
      generator: {
        model: WORKERS_AI_CONSULTATION_MODEL,
        generate: vi.fn().mockResolvedValue({ body: "回答", confidence: 0.95, citedEvidenceIds: ["e1"], hasContradiction: false, forbiddenCategories: [] }),
      },
    });
    const result = await consultationCreate(input, taskPorts);
    expect(result.outcome).toBe("created");
    expect(taskPorts.repository.create).toHaveBeenCalledWith(expect.objectContaining({ reasons: expect.arrayContaining(["invalid_model_output"]) }));
    expect(state.used).toBe(reservation);
  });

  it("saves a needs-review consultation when evidence search fails", async () => {
    const taskPorts = ports({
      evidence: { search: vi.fn().mockRejectedValue(new Error("search failed")), findByIds: vi.fn(), findEvidenceByArticles: vi.fn() },
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ outcome: "created", disposition: "needs_review", reasons: ["evidence_search_failed"], evidenceIds: [], citations: [] });
    expect(taskPorts.generator.generate).not.toHaveBeenCalled();
    expect(taskPorts.repository.createAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        body: "確認が必要です。",
        confidence: 0,
        disposition: "needs_review",
        reasons: expect.arrayContaining(["evidence_search_failed"]),
      }),
    );
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it.each<{ record: Readonly<Record<string, "passed" | "failed">>; reason: string }>([
    { record: { [WORKERS_AI_CONSULTATION_MODEL]: "failed" }, reason: "model_evaluation_failed" },
    { record: {}, reason: "model_not_evaluated" },
  ])("keeps an unevaluated or failed model in review", async ({ record, reason }) => {
    const taskPorts = ports({ modelEvaluationRecord: record });
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ outcome: "created", disposition: "needs_review", reasons: expect.arrayContaining([reason]) });
    expect(taskPorts.repository.createAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ disposition: "needs_review", reasons: expect.arrayContaining([reason]) }),
    );
  });

  it("keeps a generator answer without a model name in review even when a model has passed", async () => {
    const taskPorts = ports({
      generator: { model: undefined, generate: vi.fn().mockResolvedValue({ ...answer, model: undefined }) },
      modelEvaluationRecord: { [WORKERS_AI_CONSULTATION_MODEL]: "passed" },
    });
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ outcome: "created", disposition: "needs_review", reasons: expect.arrayContaining(["model_not_evaluated"]) });
  });

  it("reports a generator error as invalid model output, never as the budget limit, and releases its reservation", async () => {
    const { state, budget } = memoryBudget();
    const taskPorts = ports({ budget, generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate: vi.fn().mockRejectedValue(new Error("upstream 500")) } });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ outcome: "created", disposition: "needs_review", reasons: expect.arrayContaining(["invalid_model_output"]) });
    expect((result as { reasons: string[] }).reasons).not.toContain("ai_budget_exhausted");
    expect(taskPorts.repository.create).toHaveBeenCalledWith(expect.objectContaining({ reasons: expect.arrayContaining(["invalid_model_output"]) }));
    expect(state.used).toBe(0);
    error.mockRestore();
  });

  it("records the usage of a malformed model response that still reports tokens", async () => {
    const { state, budget } = memoryBudget();
    const malformed = Object.assign(new Error("Unexpected token"), { inputTokens: 10, outputTokens: 20 });
    const taskPorts = ports({ budget, generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate: vi.fn().mockRejectedValue(malformed) } });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ reasons: expect.arrayContaining(["invalid_model_output"]) });
    expect(state.used).toBe(answerNeurons);
    error.mockRestore();
  });

  it("charges the full reservation when the model responded but its answer could not be read", async () => {
    const reservation = await answerReservation();
    const { state, budget } = memoryBudget();
    const unreadable = Object.assign(new Error("Unexpected token"), { modelResponded: true });
    const taskPorts = ports({ budget, generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate: vi.fn().mockRejectedValue(unreadable) } });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await consultationCreate(input, taskPorts);
    expect(state.used).toBe(reservation);
    error.mockRestore();
  });

  it("saves a needs-review consultation with ai_budget_exhausted without calling the generator when the reservation would exceed the free allowance", async () => {
    const reservation = await answerReservation();
    const { state, budget } = memoryBudget(WORKERS_AI_FREE_DAILY_NEURONS - reservation + 1);
    const taskPorts = ports({ budget });
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({
      outcome: "created",
      disposition: "needs_review",
      reasons: ["ai_budget_exhausted"],
      evidenceIds: ["e1", "e2"],
      dailyUsageAbove99Percent: true,
    });
    expect(taskPorts.generator.generate).not.toHaveBeenCalled();
    expect(state.used).toBe(WORKERS_AI_FREE_DAILY_NEURONS - reservation + 1);
    expect(taskPorts.repository.create).toHaveBeenCalledWith(expect.objectContaining({ subject: "相談", reasons: ["ai_budget_exhausted"] }));
    expect(taskPorts.repository.createMessage).toHaveBeenCalledWith(expect.objectContaining({ body: "本文" }));
  });

  it("reports a stop below 99 percent of the free allowance as not above 99 percent", async () => {
    const longInput = { clientId: "c1", subject: "相談", body: "本文" };
    const { budget } = memoryBudget(9800);
    budget.reserveNeurons = vi.fn(async () => false);
    const result = await consultationCreate(longInput, ports({ budget }));
    expect(result).toMatchObject({ outcome: "created", reasons: ["ai_budget_exhausted"], dailyUsageAbove99Percent: false });
  });

  it("reports a rejected reservation below 99 percent of the free allowance as not above 99 percent", async () => {
    const { budget } = memoryBudget(9800);
    budget.reserveNeurons = vi.fn(async () => false);
    const result = await consultationCreate(input, ports({ budget }));
    expect(result).toMatchObject({ outcome: "created", reasons: ["ai_budget_exhausted"], dailyUsageAbove99Percent: false });
  });

  it("still generates when the reservation fits exactly within the free allowance", async () => {
    const reservation = await answerReservation();
    const { budget } = memoryBudget(WORKERS_AI_FREE_DAILY_NEURONS - reservation);
    const taskPorts = ports({ budget });
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ outcome: "created" });
    expect(taskPorts.generator.generate).toHaveBeenCalledOnce();
  });

  it("reserves before the call so two simultaneous consultations cannot both pass the last reservation", async () => {
    const reservation = await answerReservation();
    const { state, budget } = memoryBudget(WORKERS_AI_FREE_DAILY_NEURONS - reservation);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const generate = vi.fn(async () => {
      await gate;
      return answer;
    });
    const first = consultationCreate(input, ports({ budget, generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate } }));
    const second = consultationCreate(input, ports({ budget, generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate } }));
    release();
    const results = await Promise.all([first, second]);
    const reasons = results.map((result) => (result.outcome === "created" ? result.reasons : []));
    expect(generate).toHaveBeenCalledOnce();
    expect(reasons.filter((item) => item.includes("ai_budget_exhausted"))).toHaveLength(1);
    expect(state.used).toBe(WORKERS_AI_FREE_DAILY_NEURONS - reservation + answerNeurons);
  });

  it("uses article proposals before full-text evidence", async () => {
    const taskPorts = ports({
      evidence: {
        search: vi.fn().mockResolvedValue([{ id: "fts-1", title: "全文", locator: "1", sourceUrl: "url", body: "本文" }]),
        findByIds: vi.fn(),
        findEvidenceByArticles: vi.fn().mockResolvedValue([{ id: "article-32", title: "労働基準法", locator: "第32条", sourceUrl: "url", body: "本文" }]),
      },
      articleProposer: { propose: vi.fn().mockResolvedValue({ articles: [{ lawTitle: "労働基準法", locator: "第32条" }] }) },
    });
    await consultationCreate(input, taskPorts);
    expect(taskPorts.generator.generate.mock.calls[0][0].evidence.map((item: { id: string }) => item.id)).toEqual(["article-32", "fts-1"]);
  });

  it("falls back to full-text evidence when article proposal fails", async () => {
    const taskPorts = ports({ articleProposer: { propose: vi.fn().mockRejectedValue(new Error("proposal failure text")) } });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await consultationCreate(input, taskPorts);
    expect(result.outcome).toBe("created");
    expect(taskPorts.generator.generate.mock.calls[0][0].evidence.map((item: { id: string }) => item.id)).toEqual(["e1", "e2"]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("proposal failure text"));
    error.mockRestore();
  });

  it("does not call the article proposer after the daily budget is exhausted", async () => {
    const articleProposer = { propose: vi.fn() };
    const { budget } = memoryBudget(WORKERS_AI_FREE_DAILY_NEURONS);
    const taskPorts = ports({ articleProposer, budget });
    const result = await consultationCreate(input, taskPorts);
    expect(result).toMatchObject({ outcome: "created", reasons: ["ai_budget_exhausted"] });
    expect(articleProposer.propose).not.toHaveBeenCalled();
    expect(taskPorts.evidence.search).toHaveBeenCalledWith("相談 本文");
  });

  it("records the article proposer's Workers AI usage in Neurons", async () => {
    const { state, budget } = memoryBudget();
    const articleNeurons = convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 1000000, outputTokens: 0 });
    await consultationCreate(
      input,
      ports({ budget, articleProposer: { propose: vi.fn().mockResolvedValue({ articles: [], inputTokens: 1000000, outputTokens: 0 }) } }),
    );
    expect(state.used).toBe(articleNeurons + answerNeurons);
  });

  it("records article proposer usage when proposal parsing fails", async () => {
    const { state, budget } = memoryBudget();
    const proposalFailure = Object.assign(new Error("response was not parseable"), { inputTokens: 1000, outputTokens: 50 });
    await consultationCreate(input, ports({ budget, articleProposer: { propose: vi.fn().mockRejectedValue(proposalFailure) } }));
    expect(state.used).toBe(convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 1000, outputTokens: 50 }) + answerNeurons);
  });

  it("releases the article reservation when the proposer fails without a usage object", async () => {
    const { state, budget } = memoryBudget();
    await consultationCreate(input, ports({ budget, articleProposer: { propose: vi.fn().mockRejectedValue(new Error("binding down")) } }));
    expect(state.used).toBe(answerNeurons);
  });

  it("records article proposer usage when article lookup fails after a successful proposal", async () => {
    const { state, budget } = memoryBudget();
    const taskPorts = ports({
      budget,
      articleProposer: {
        propose: vi.fn().mockResolvedValue({ articles: [{ lawTitle: "労働基準法", locator: "第32条" }], inputTokens: 1000, outputTokens: 50 }),
      },
      evidence: {
        search: vi.fn().mockResolvedValue([{ id: "fts-1", title: "全文", locator: "1", sourceUrl: "url", body: "本文" }]),
        findByIds: vi.fn(),
        findEvidenceByArticles: vi.fn().mockRejectedValue(new Error("lookup failed after proposal")),
      },
    });
    await consultationCreate(input, taskPorts);
    expect(state.used).toBe(convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 1000, outputTokens: 50 }) + answerNeurons);
  });

  it("records the article proposal cost when full-text search fails after the proposal call", async () => {
    const { state, budget } = memoryBudget();
    const taskPorts = ports({
      budget,
      articleProposer: {
        propose: vi.fn().mockResolvedValue({ articles: [{ lawTitle: "労働基準法", locator: "第32条" }], inputTokens: 1000000, outputTokens: 0 }),
      },
      evidence: {
        search: vi.fn().mockRejectedValue(new Error("full text unavailable")),
        findByIds: vi.fn(),
        findEvidenceByArticles: vi.fn().mockResolvedValue([]),
      },
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await consultationCreate(input, taskPorts);
    expect(state.used).toBe(convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 1000000, outputTokens: 0 }));
    expect(result).toMatchObject({ outcome: "created", disposition: "needs_review", reasons: ["evidence_search_failed"], evidenceIds: [], citations: [] });
    expect(taskPorts.generator.generate).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("consultationCreate failed generation", () => {
  it("releases the reserved Workers AI budget when the generator throws", async () => {
    const reservation = convertTokensToNeurons({
      model: WORKERS_AI_CONSULTATION_MODEL,
      inputTokens: promptInputTokenBound(
        buildConsultationAnswerPrompt({
          subject: "相談",
          body: "本文",
          evidence: [
            { id: "e1", title: "法令", locator: "1", sourceUrl: "url", body: "本文" },
            { id: "e2", title: "通達", locator: null, sourceUrl: "url", body: "本文" },
          ],
        }),
      ),
      outputTokens: CONSULTATION_MAX_OUTPUT_TOKENS,
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const taskPorts = ports({ generator: { model: WORKERS_AI_CONSULTATION_MODEL, generate: vi.fn().mockRejectedValue(new Error("model down")) } });
    const result = await consultationCreate({ clientId: "c1", subject: "相談", body: "本文" }, taskPorts);
    expect(result).toMatchObject({ outcome: "created", reasons: expect.arrayContaining(["invalid_model_output"]) });
    expect(taskPorts.budget.reserveNeurons).toHaveBeenCalledWith("2026-12-20", reservation, 10000);
    expect(taskPorts.budget.recordUsedNeurons).toHaveBeenCalledWith("2026-12-20", -reservation);
    error.mockRestore();
  });
});

describe("consultationCreate input size", () => {
  const inputTokenBoundOf = (subject: string, body: string) => promptInputTokenBound(buildConsultationAnswerPrompt({ subject, body, evidence: [] }));
  const bodyAtInputTokenLimit = () => {
    const emptyBound = inputTokenBoundOf("相談", "");
    const oneCharacterBound = inputTokenBoundOf("相談", "a");
    const bodyLength = (CONSULTATION_MAX_INPUT_TOKENS - emptyBound) / (oneCharacterBound - emptyBound);
    if (!Number.isInteger(bodyLength)) throw new Error("The input token bound cannot be reached with unescaped ASCII input");
    return "a".repeat(bodyLength);
  };

  it.each([
    {
      name: "accepts input exactly at the input token bound",
      subject: "相談",
      body: bodyAtInputTokenLimit(),
      outcome: "created",
    },
    {
      name: "rejects input one byte over the input token bound before any work",
      subject: "相談",
      body: `${bodyAtInputTokenLimit()}a`,
      outcome: "input_too_long",
    },
    {
      name: "rejects multibyte input over the bound while below 8,000 characters",
      subject: "相談",
      body: "あ".repeat(Math.floor((CONSULTATION_MAX_INPUT_TOKENS - inputTokenBoundOf("相談", "")) / 3) + 1),
      outcome: "input_too_long",
    },
    {
      name: "accepts multibyte input within the bound",
      subject: "相談",
      body: "あ".repeat(1000),
      outcome: "created",
    },
  ])("$name", async ({ subject, body, outcome }) => {
    const articleProposer = { propose: vi.fn().mockResolvedValue({ articles: [] }) };
    const taskPorts = ports({ articleProposer });
    const result = await consultationCreate({ clientId: "c1", subject, body }, taskPorts);
    expect(result.outcome).toBe(outcome);
    expect(taskPorts.generator.generate).toHaveBeenCalledTimes(outcome === "created" ? 1 : 0);
    expect(taskPorts.budget.reserveNeurons).toHaveBeenCalledTimes(outcome === "created" ? 2 : 0);
    if (outcome === "input_too_long") {
      expect(taskPorts.evidence.search).not.toHaveBeenCalled();
      expect(articleProposer.propose).not.toHaveBeenCalled();
      expect(taskPorts.repository.create).not.toHaveBeenCalled();
      expect(taskPorts.repository.createMessage).not.toHaveBeenCalled();
      expect(taskPorts.repository.createAnswer).not.toHaveBeenCalled();
      expect(taskPorts.repository.createAgentRun).not.toHaveBeenCalled();
    }
  });
});
