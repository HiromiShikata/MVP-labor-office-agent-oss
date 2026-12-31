ALTER TABLE application_drafts ADD COLUMN edited_by TEXT REFERENCES users(id);
ALTER TABLE application_drafts ADD COLUMN edited_at TEXT;
CREATE TABLE tenant_evidence_materials (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  client_id TEXT NULL REFERENCES clients(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  locator TEXT NULL,
  source_url TEXT NOT NULL,
  source_version TEXT NOT NULL,
  registered_by TEXT NOT NULL REFERENCES users(id),
  registered_at TEXT NOT NULL
);
CREATE INDEX tenant_evidence_materials_tenant_id_idx ON tenant_evidence_materials(tenant_id);
