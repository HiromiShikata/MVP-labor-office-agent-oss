PRAGMA defer_foreign_keys = ON;
CREATE TABLE user_sessions_backup AS SELECT token_digest, user_id, created_at, expires_at FROM user_sessions;
DROP TABLE user_sessions;
CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NULL CHECK (role IS NULL OR role IN ('SuperAdmin','Owner')),
  created_at TEXT NOT NULL,
  CHECK ((role='SuperAdmin' AND tenant_id IS NULL) OR (role='Owner' AND tenant_id IS NOT NULL) OR (role IS NULL AND tenant_id IS NOT NULL))
);
INSERT INTO users_new(id,tenant_id,email,password_hash,role,created_at) SELECT id,tenant_id,email,password_hash,role,created_at FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;
CREATE TABLE user_sessions (
  token_digest TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX user_sessions_user_id_idx ON user_sessions(user_id);
INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) SELECT token_digest,user_id,created_at,expires_at FROM user_sessions_backup;
DROP TABLE user_sessions_backup;
CREATE TABLE roles (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), name TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(tenant_id, name));
CREATE TABLE role_scopes (role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, scope TEXT NOT NULL CHECK (scope IN ('consultation','procedure','grant','client','user-and-role','subscription-and-billing','audit-log-view')), PRIMARY KEY(role_id, scope));
CREATE TABLE user_roles (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, PRIMARY KEY(user_id, role_id));
CREATE TABLE user_clients (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE, PRIMARY KEY(user_id, client_id));
CREATE TABLE audit_events (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), actor_user_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, target_path TEXT NOT NULL, status INTEGER NOT NULL, occurred_at TEXT NOT NULL);
CREATE INDEX audit_events_tenant_occurred_at_idx ON audit_events(tenant_id, occurred_at);
