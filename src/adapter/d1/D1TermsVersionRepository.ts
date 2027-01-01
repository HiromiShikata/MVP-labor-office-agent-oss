import type { TermsVersion, TermsVersionKind } from "../../domain/terms/terms-version";
import type { TermsVersionRepository } from "../../domain/usecase/adapter-interface/repository/terms-version-repository";

type Row = { id: string; kind: TermsVersionKind; name: string; effective_at: string; body: string };
const map = (row: Row): TermsVersion => ({ id: row.id, kind: row.kind, name: row.name, effectiveAt: row.effective_at, body: row.body });
export class D1TermsVersionRepository implements TermsVersionRepository {
  constructor(private readonly db: D1Database) {}
  async findCurrent(kind: TermsVersionKind, at: string) {
    const row = await this.db
      .prepare("SELECT id,kind,name,effective_at,body FROM terms_versions WHERE kind=? AND effective_at<=? ORDER BY effective_at DESC,id DESC LIMIT 1")
      .bind(kind, at)
      .first<Row>();
    return row ? map(row) : null;
  }
  async findByKindAndName(kind: TermsVersionKind, name: string) {
    const row = await this.db.prepare("SELECT id,kind,name,effective_at,body FROM terms_versions WHERE kind=? AND name=?").bind(kind, name).first<Row>();
    return row ? map(row) : null;
  }
  async create(version: TermsVersion) {
    await this.db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES(?,?,?,?,?)")
      .bind(version.id, version.kind, version.name, version.effectiveAt, version.body)
      .run();
  }
}
