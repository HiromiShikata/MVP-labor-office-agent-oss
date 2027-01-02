import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1ConsultationRepository } from "./D1ConsultationRepository";

type SqlitePreparedStatement = {
  get(...parameters: unknown[]): unknown;
  all(...parameters: unknown[]): unknown[];
  run(...parameters: unknown[]): unknown;
};
type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): SqlitePreparedStatement;
  close(): void;
};
const requireFromTest = createRequire(import.meta.url);
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

function createMigratedD1(): { database: SqliteDatabase; d1: D1Database } {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  const d1 = {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async first<T>() {
          return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
        },
        async all<T>() {
          return { results: database.prepare(sql).all(...parameters) as T[] };
        },
        async run() {
          const result = database.prepare(sql).run(...parameters) as { changes: number };
          return { success: true, meta: { changes: result.changes } };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

describe("D1ConsultationRepository Anthropic usage", () => {
  it("returns zero for an unknown day and adds reservations through upsert", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);

    await expect(repository.findUsedAnthropicMicroUsd("2026-12-20")).resolves.toBe(0);
    database.prepare("INSERT INTO ai_usage(day,neurons) VALUES (?, ?)").run("2026-12-20", 0);
    await repository.recordUsedAnthropicMicroUsd("2026-12-20", 4000);
    await repository.recordUsedAnthropicMicroUsd("2026-12-20", 6000);

    await expect(repository.findUsedAnthropicMicroUsd("2026-12-20")).resolves.toBe(10000);
    await expect(repository.findUsedAnthropicMicroUsd("2026-12-21")).resolves.toBe(0);
    database.close();
  });
});

describe("D1ConsultationRepository topic persistence", () => {
  it("round-trips topic through create, list, and find", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("client-1", "顧問先", "千葉県", "千葉市", "製造", "10", "2026-12-20");
    const repository = new D1ConsultationRepository(d1);
    await repository.create({
      id: "consultation-1",
      clientId: "client-1",
      subject: "賃金相談",
      status: "auto_answered",
      createdAt: "2026-12-20T00:00:00Z",
      updatedAt: "2026-12-20T00:00:00Z",
      disposition: "auto_answered",
      reasons: [],
      topic: "賃金",
    } as Parameters<typeof repository.create>[0]);

    await expect(repository.list("client-1", null)).resolves.toEqual([expect.objectContaining({ id: "consultation-1", topic: "賃金" })]);
    await expect(repository.find("consultation-1")).resolves.toEqual(expect.objectContaining({ id: "consultation-1", topic: "賃金" }));
    database.close();
  });

  it("omits topic when the database row is NULL", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("client-1", "顧問先", "千葉県", "千葉市", "製造", "10", "2026-12-20");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,topic) VALUES (?,?,?,?,?,?,?)")
      .run("consultation-null", "client-1", "相談", "needs_review", "2026-12-20", "2026-12-20", null);
    const repository = new D1ConsultationRepository(d1);

    const record = (await repository.find("consultation-null")) as Record<string, unknown>;
    expect(record).not.toHaveProperty("topic");
    database.close();
  });
});

describe("D1ConsultationRepository consultation ordering", () => {
  it("lists consultations newest first, breaking ties by id, through SQLite", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("client-1", "顧問先", "千葉県", "千葉市", "製造", "10", "2026-12-20");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .run("consultation-old", "client-1", "古い相談", "needs_review", "2026-12-20T00:00:00Z", "2026-12-20T00:00:00Z");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .run("consultation-new", "client-1", "新しい相談", "needs_review", "2026-12-21T00:00:00Z", "2026-12-21T00:00:00Z");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .run("consultation-tie-a", "client-1", "同時刻A", "needs_review", "2026-12-22T00:00:00Z", "2026-12-22T00:00:00Z");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .run("consultation-tie-b", "client-1", "同時刻B", "needs_review", "2026-12-22T00:00:00Z", "2026-12-22T00:00:00Z");
    const repository = new D1ConsultationRepository(d1);

    await expect(repository.list("client-1", null)).resolves.toEqual([
      expect.objectContaining({ id: "consultation-tie-b" }),
      expect.objectContaining({ id: "consultation-tie-a" }),
      expect.objectContaining({ id: "consultation-new" }),
      expect.objectContaining({ id: "consultation-old" }),
    ]);
    database.close();
  });
});

describe("D1ConsultationRepository answer editing", () => {
  it("updates the answer body and keeps human edits out of the evidence lookup", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("client-1", "顧問先", "千葉県", "千葉市", "製造", "10", "2026-12-20");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .run("consultation-1", "client-1", "相談", "needs_review", "2026-12-20", "2026-12-20");
    database
      .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("answer-1", "consultation-1", "original", 0.8, "needs_review", null, "2026-12-20");
    database
      .prepare("INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run("run-ai", "consultation-1", "answer", "model", "hash", '["evidence-ai"]', 0.8, "answered", "2026-12-22T00:00:00Z");
    const repository = new D1ConsultationRepository(d1);

    await (repository as unknown as { updateAnswerBody(id: string, body: string): Promise<void> }).updateAnswerBody("consultation-1", "edited");
    database
      .prepare("INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run("run-human-edit", "consultation-1", "human_edit", "office", "", "[]", null, "human_edit", "2026-12-22T00:00:01Z");

    await expect(repository.findAnswer("consultation-1")).resolves.toMatchObject({ body: "edited" });
    await expect(repository.findAgentEvidenceIds("consultation-1")).resolves.toEqual(["evidence-ai"]);
    database.close();
  });
});

describe("D1ConsultationRepository answer body condition", () => {
  it("leaves the body of a replied consultation unchanged and reports that nothing was updated", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("client-1", "顧問先", "千葉県", "千葉市", "製造", "10", "2026-12-20");
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .run("consultation-1", "client-1", "相談", "replied", "2026-12-20", "2026-12-21");
    database
      .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("answer-1", "consultation-1", "approved body", 0.8, "needs_review", "office", "2026-12-20");
    const repository = new D1ConsultationRepository(d1);

    const updated = await (repository as unknown as { updateAnswerBody(id: string, body: string): Promise<boolean> }).updateAnswerBody(
      "consultation-1",
      "overwritten",
    );

    expect(updated).toBe(false);
    await expect(repository.findAnswer("consultation-1")).resolves.toMatchObject({ body: "approved body" });
    database.close();
  });
});

describe("D1ConsultationRepository Neuron reservations", () => {
  it("reserves a call only when the day's total stays within the limit, and reports the outcome", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);

    await expect(repository.reserveNeurons("2026-12-20", 101, 10000)).resolves.toBe(true);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(101);
    await expect(repository.reserveNeurons("2026-12-20", 9900, 10000)).resolves.toBe(false);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(101);
    await expect(repository.reserveNeurons("2026-12-20", 9899, 10000)).resolves.toBe(true);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(10000);
    database.close();
  });

  it("settles a reservation to the actual Neurons with a signed adjustment", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);

    await repository.reserveNeurons("2026-12-20", 101, 10000);
    await repository.recordUsedNeurons("2026-12-20", -80);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(21);
    database.close();
  });
});

describe("D1ConsultationRepository evidence and usage contract", () => {
  it("finds evidence by full text, proposed articles, and ids, and records usage", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);
    const text = await repository.findEvidence("有給休暇");
    expect(text.some((record) => record.body.includes("有給休暇"))).toBe(true);
    const articles = await repository.findEvidenceByArticles([{ lawTitle: "労働基準法", locator: "第32条" }]);
    expect(articles.some((record) => record.locator === "第32条")).toBe(true);
    expect(await repository.findEvidenceByArticles([])).toEqual([]);
    expect(await repository.findEvidenceByIds([])).toEqual([]);
    const id = text[0]?.id;
    expect(id).toEqual(expect.any(String));
    expect(await repository.findEvidenceByIds([id as string])).toEqual([expect.objectContaining({ id })]);
    expect(await repository.findUsage("2026-12-31")).toBe(0);
    await repository.recordUsage("2026-12-31", 17);
    expect(await repository.findUsage("2026-12-31")).toBe(17);
    database.close();
  });
});
