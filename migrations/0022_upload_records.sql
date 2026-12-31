CREATE TABLE upload_records (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('users', 'organizations')),
  row_count INTEGER NOT NULL,
  imported_count INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX upload_records_tenant_id_idx ON upload_records(tenant_id);
