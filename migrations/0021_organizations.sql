PRAGMA defer_foreign_keys = ON;
CREATE TABLE role_scopes_backup AS SELECT role_id, scope FROM role_scopes;
DROP TABLE role_scopes;
CREATE TABLE role_scopes (role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, scope TEXT NOT NULL CHECK (scope IN ('consultation','procedure','grant','client','user-and-role','subscription-and-billing','audit-log-view','organization')), PRIMARY KEY(role_id, scope));
INSERT INTO role_scopes(role_id,scope) SELECT role_id,scope FROM role_scopes_backup;
DROP TABLE role_scopes_backup;
CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK (kind IN ('department','client')),
  name TEXT NULL,
  client_id TEXT NULL UNIQUE REFERENCES clients(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((kind='department' AND name IS NOT NULL AND client_id IS NULL) OR (kind='client' AND name IS NULL AND client_id IS NOT NULL))
);
CREATE INDEX organizations_tenant_id_idx ON organizations(tenant_id);
CREATE TABLE organization_memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  PRIMARY KEY(user_id, organization_id)
);
CREATE INDEX organization_memberships_organization_id_idx ON organization_memberships(organization_id);
CREATE TABLE organization_view_grants (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  PRIMARY KEY(user_id, organization_id)
);
CREATE INDEX organization_view_grants_organization_id_idx ON organization_view_grants(organization_id);
