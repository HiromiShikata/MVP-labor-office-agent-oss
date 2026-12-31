PRAGMA foreign_keys = OFF;
ALTER TABLE upload_records RENAME TO upload_records_backup;
CREATE TABLE upload_records (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('users', 'organizations', 'clients')),
  row_count INTEGER NOT NULL,
  imported_count INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO upload_records(id,tenant_id,actor_user_id,kind,row_count,imported_count,created_at)
SELECT id,tenant_id,actor_user_id,kind,row_count,imported_count,created_at FROM upload_records_backup;
DROP TABLE upload_records_backup;
CREATE INDEX upload_records_tenant_id_idx ON upload_records(tenant_id);
PRAGMA foreign_keys = ON;
