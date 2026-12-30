CREATE TABLE tenant_sso_connections (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  provider TEXT NOT NULL CHECK (provider IN ('google', 'microsoft')),
  client_id TEXT NOT NULL,
  client_secret_ciphertext TEXT NOT NULL,
  microsoft_tenant_id TEXT,
  allowed_email_domain TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE tenant_sso_login_attempts (
  state_digest TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
