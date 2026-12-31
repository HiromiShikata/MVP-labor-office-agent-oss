CREATE TABLE tenant_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  notification_email TEXT NULL,
  consultation_auto_answer TEXT NOT NULL DEFAULT 'unset' CHECK (consultation_auto_answer IN ('unset', 'enabled', 'disabled'))
);
