CREATE TABLE terms_versions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('terms-of-service','privacy-policy','specified-commercial-transactions')),
  name TEXT NOT NULL,
  effective_at TEXT NOT NULL,
  body TEXT NOT NULL,
  UNIQUE(kind, name)
);
CREATE INDEX terms_versions_current_idx ON terms_versions(kind, effective_at);
CREATE TABLE terms_consents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  terms_version_id TEXT NOT NULL REFERENCES terms_versions(id),
  consented_at TEXT NOT NULL,
  UNIQUE(user_id, terms_version_id)
);
CREATE TRIGGER terms_versions_no_update BEFORE UPDATE ON terms_versions BEGIN SELECT RAISE(ABORT, 'terms_versions rows are immutable'); END;
CREATE TRIGGER terms_versions_no_delete BEFORE DELETE ON terms_versions BEGIN SELECT RAISE(ABORT, 'terms_versions rows are immutable'); END;
