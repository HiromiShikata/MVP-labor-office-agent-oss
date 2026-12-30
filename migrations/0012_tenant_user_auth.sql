CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('SuperAdmin','Owner')),
  created_at TEXT NOT NULL,
  CHECK ((role='SuperAdmin' AND tenant_id IS NULL) OR (role='Owner' AND tenant_id IS NOT NULL))
);
CREATE TABLE user_sessions (
  token_digest TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX user_sessions_user_id_idx ON user_sessions(user_id);
ALTER TABLE clients ADD COLUMN tenant_id TEXT REFERENCES tenants(id);
INSERT INTO tenants(id,name,created_at)
SELECT 'tenant-legacy-clients','Clients before tenants','1970-01-01T00:00:00.000Z'
WHERE EXISTS (SELECT 1 FROM clients);
UPDATE clients SET tenant_id='tenant-legacy-clients' WHERE tenant_id IS NULL;
