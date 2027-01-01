import type { ConsultationRepository } from "../../domain/usecase/adapter-interface/repository/consultation-repository";
import type { EvidenceRepository } from "../../domain/usecase/adapter-interface/repository/evidence-repository";
import type { UsageBudgetRepository } from "../../domain/usecase/adapter-interface/repository/usage-budget-repository";
import { buildEvidenceArticleLookup } from "./evidence-article-query";
import { buildEvidenceMatchQuery, EVIDENCE_FTS_SQL } from "./evidence-fts-query";
export class D1ConsultationRepository implements ConsultationRepository, UsageBudgetRepository {
  constructor(private readonly db: D1Database) {}
  async findEvidence(query: string) {
    return (await this.db.prepare(EVIDENCE_FTS_SQL).bind(query).all<EvidenceDatabaseRecord>()).results.map(mapEvidence);
  }
  async search(query: string) {
    const matchQuery = buildEvidenceMatchQuery(query);
    return matchQuery === null ? [] : this.findEvidence(matchQuery);
  }
  async findEvidenceByArticles(articles: Parameters<NonNullable<EvidenceRepository["findEvidenceByArticles"]>>[0]) {
    const lookup = buildEvidenceArticleLookup(articles);
    return lookup === null
      ? []
      : (
          await this.db
            .prepare(lookup.sql)
            .bind(...lookup.params)
            .all<EvidenceDatabaseRecord>()
        ).results.map(mapEvidence);
  }
  async findByIds(ids: string[]) {
    if (!ids.length)
      return (
        await this.db
          .prepare("SELECT evidence.id,evidence.title,evidence.locator,evidence.source_url FROM evidence LEFT JOIN evidence_fts ON 0 WHERE 0")
          .all<EvidenceDatabaseRecord>()
      ).results.map((row) => ({ id: row.id, title: row.title, locator: row.locator, sourceUrl: row.source_url }));
    return (
      await this.db
        .prepare(`SELECT id,title,locator,source_url,body FROM evidence WHERE id IN (${ids.map(() => "?").join(",")})`)
        .bind(...ids)
        .all<EvidenceDatabaseRecord>()
    ).results.map(mapEvidence);
  }
  async findUsedNeurons(day: string) {
    return (await this.db.prepare("SELECT neurons FROM ai_usage WHERE day=?").bind(day).first<{ neurons: number }>())?.neurons ?? 0;
  }
  async recordUsedNeurons(day: string, neurons: number) {
    await this.db
      .prepare("INSERT INTO ai_usage(day,neurons) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET neurons=neurons+excluded.neurons")
      .bind(day, neurons)
      .run();
  }
  async reserveNeurons(day: string, neurons: number, limit: number) {
    const row = await this.db
      .prepare(
        "INSERT INTO ai_usage(day,neurons,anthropic_micro_usd) SELECT ?,?,0 WHERE ? <= ? ON CONFLICT(day) DO UPDATE SET neurons=neurons+excluded.neurons WHERE neurons+excluded.neurons <= ? RETURNING neurons",
      )
      .bind(day, neurons, neurons, limit, limit)
      .first<{ neurons: number }>();
    return row !== null && row !== undefined;
  }
  async findUsedAnthropicMicroUsd(day: string) {
    return (
      (await this.db.prepare("SELECT anthropic_micro_usd FROM ai_usage WHERE day=?").bind(day).first<{ anthropic_micro_usd: number }>())?.anthropic_micro_usd ??
      0
    );
  }
  async recordUsedAnthropicMicroUsd(day: string, microUsd: number) {
    await this.db
      .prepare(
        "INSERT INTO ai_usage(day,neurons,anthropic_micro_usd) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET anthropic_micro_usd=anthropic_micro_usd+excluded.anthropic_micro_usd",
      )
      .bind(day, 0, microUsd)
      .run();
  }
  async findUsage(day: string) {
    return this.findUsedNeurons(day);
  }
  async recordUsage(day: string, neurons: number) {
    return this.recordUsedNeurons(day, neurons);
  }
  async create(record: Parameters<ConsultationRepository["create"]>[0]) {
    await this.db
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic) VALUES(?,?,?,?,?,?,?,?,?)")
      .bind(
        record.id,
        record.clientId,
        record.subject,
        record.status,
        record.createdAt,
        record.updatedAt,
        record.disposition,
        JSON.stringify(record.reasons),
        record.topic ?? null,
      )
      .run();
  }
  async createMessage(record: Parameters<ConsultationRepository["createMessage"]>[0]) {
    await this.db
      .prepare("INSERT INTO consultation_messages(id,consultation_id,sender_role,body,created_at) VALUES(?,?,?,?,?)")
      .bind(record.id, record.consultationId, "client", record.body, record.createdAt)
      .run();
  }
  async createAnswer(record: Parameters<ConsultationRepository["createAnswer"]>[0]) {
    await this.db
      .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind(record.id, record.consultationId, record.body, record.confidence, record.disposition, null, record.createdAt)
      .run();
  }
  async createAgentRun(record: Parameters<ConsultationRepository["createAgentRun"]>[0]) {
    await this.db
      .prepare("INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
      .bind(
        record.id,
        record.consultationId,
        record.task ?? "consultation",
        record.model,
        "",
        JSON.stringify(record.evidenceIds),
        record.confidence,
        record.decision,
        record.createdAt,
      )
      .run();
  }
  async list(clientId: string | null, status: string | null) {
    const result = await this.db
      .prepare(
        `SELECT id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic FROM consultations${clientId || status ? ` WHERE ${[clientId ? "client_id=?" : "", status ? "status=?" : ""].filter(Boolean).join(" AND ")}` : ""} ORDER BY created_at DESC,id DESC`,
      )
      .bind(...[clientId, status].filter((value): value is string => Boolean(value)))
      .all<ConsultationDatabaseRecord>();
    return result.results.map(mapConsultation);
  }
  async find(id: string) {
    const row = await this.db
      .prepare("SELECT id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic FROM consultations WHERE id=?")
      .bind(id)
      .first<ConsultationDatabaseRecord>();
    if (!row) return null;
    const question = await this.db
      .prepare("SELECT body AS question FROM consultation_messages WHERE consultation_id=? AND sender_role='client' ORDER BY created_at LIMIT 1")
      .bind(id)
      .first<{ question?: string }>();
    return mapConsultation({ ...row, question: row.question ?? question?.question });
  }
  async findAnswer(id: string) {
    const statement = this.db.prepare("SELECT body,confidence,disposition,approved_by FROM answers WHERE consultation_id=?").bind(id);
    const rows = await statement.all<{ body: string; confidence: number; disposition: string; approved_by: string | null }>();
    const row = rows.results[0] ?? (await statement.first<{ body: string; confidence: number; disposition: string; approved_by: string | null }>());
    return row ? { body: row.body, confidence: row.confidence, disposition: row.disposition, approvedBy: row.approved_by } : null;
  }
  async findAgentEvidenceIds(id: string) {
    const row = await this.db
      .prepare("SELECT evidence_ids_json FROM agent_runs WHERE consultation_id=? AND task<>? ORDER BY created_at DESC,id DESC LIMIT 1")
      .bind(id, "human_edit")
      .first<{ evidence_ids_json: string }>();
    return row?.evidence_ids_json ? (JSON.parse(row.evidence_ids_json) as string[]) : [];
  }
  async updateAnswerBody(id: string, body: string, markHumanEdit = true): Promise<boolean> {
    const guard = "EXISTS (SELECT 1 FROM consultations WHERE id=? AND status<>'replied')";
    const statement = markHumanEdit
      ? `UPDATE answers SET body=?,disposition='human_edit' WHERE consultation_id=? AND ${guard}`
      : `UPDATE answers SET body=? WHERE consultation_id=? AND ${guard}`;
    const result = await this.db.prepare(statement).bind(body, id, id).run();
    return result.meta.changes > 0;
  }
  async findEvidenceByIds(ids: string[]) {
    return this.findByIds(ids);
  }
  async approve(id: string, timestamp: string, approvedBy: string) {
    await this.db.batch([
      this.db.prepare("UPDATE answers SET approved_by=? WHERE consultation_id=?").bind(approvedBy, id),
      this.db.prepare("UPDATE consultations SET status='replied',updated_at=? WHERE id=?").bind(timestamp, id),
    ]);
  }
  async requestReview(id: string, timestamp: string) {
    await this.db
      .prepare("UPDATE consultations SET status='review_requested',review_requested_at=?,updated_at=? WHERE id=?")
      .bind(timestamp, timestamp, id)
      .run();
  }
}
type EvidenceDatabaseRecord = { id: string; title: string; locator: string | null; source_url: string; body: string };
type ConsultationDatabaseRecord = {
  id: string;
  client_id: string;
  subject: string;
  question?: string;
  status: string;
  created_at: string;
  updated_at?: string;
  disposition?: string;
  reasons_json?: string;
  reason?: string;
  topic?: string | null;
};
const mapEvidence = (row: EvidenceDatabaseRecord) => ({ id: row.id, title: row.title, locator: row.locator, sourceUrl: row.source_url, body: row.body });
const mapConsultation = (row: ConsultationDatabaseRecord) => ({
  id: row.id,
  clientId: row.client_id,
  subject: row.subject,
  ...(row.question ? { question: row.question } : {}),
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  disposition: row.disposition,
  reasons: row.reasons_json ? (JSON.parse(row.reasons_json) as string[]) : row.reason ? [row.reason] : [],
  ...(row.topic !== null && row.topic !== undefined ? { topic: row.topic } : {}),
});
