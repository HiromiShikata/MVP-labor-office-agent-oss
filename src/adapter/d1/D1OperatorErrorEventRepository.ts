import type { OperatorErrorEvent } from "../../domain/error-notification/operator-error-event";
import type { OperatorErrorEventRepository } from "../../domain/error-notification/operator-error-event-repository";

type OperatorErrorEventRow = { id: string; occurred_at: string; route_kind: string; error_kind: string };

export class D1OperatorErrorEventRepository implements OperatorErrorEventRepository {
  constructor(private readonly db: D1Database) {}

  async save(event: OperatorErrorEvent): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO operator_http_error_events(id,occurred_at,route_kind,error_kind,sent_at,claim_id) VALUES(lower(hex(randomblob(16))),?,?,?,NULL,NULL)",
      )
      .bind(event.occurredAt, event.routeKind, event.errorKind)
      .run();
  }

  async claimUnsent(claimId: string): Promise<number> {
    const result = await this.db.prepare("UPDATE operator_http_error_events SET claim_id=? WHERE sent_at IS NULL AND claim_id IS NULL").bind(claimId).run();
    return result.meta.changes;
  }

  async listClaimed(claimId: string): Promise<{ id: string; event: OperatorErrorEvent }[]> {
    const rows = await this.db
      .prepare("SELECT id,occurred_at,route_kind,error_kind FROM operator_http_error_events WHERE claim_id=? AND sent_at IS NULL ORDER BY occurred_at,id")
      .bind(claimId)
      .all<OperatorErrorEventRow>();
    return rows.results.map((row) => ({ id: row.id, event: { occurredAt: row.occurred_at, routeKind: row.route_kind, errorKind: row.error_kind } }));
  }

  async markSent(claimId: string, sentAt: string): Promise<void> {
    await this.db.prepare("UPDATE operator_http_error_events SET sent_at=? WHERE claim_id=? AND sent_at IS NULL").bind(sentAt, claimId).run();
  }

  async releaseClaim(claimId: string): Promise<void> {
    await this.db.prepare("UPDATE operator_http_error_events SET claim_id=NULL WHERE claim_id=? AND sent_at IS NULL").bind(claimId).run();
  }
}
