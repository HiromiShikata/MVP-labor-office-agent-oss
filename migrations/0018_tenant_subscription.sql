CREATE TABLE tenant_subscriptions (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  stripe_customer_id TEXT NOT NULL,
  stripe_subscription_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  current_period_start TEXT NOT NULL,
  current_period_end TEXT NOT NULL,
  cancel_at_period_end INTEGER NOT NULL CHECK (cancel_at_period_end IN (0,1)),
  updated_at TEXT NOT NULL
);
CREATE TABLE stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  tenant_id TEXT NULL REFERENCES tenants(id),
  event_type TEXT NOT NULL,
  claimed_at TEXT NOT NULL,
  processed_at TEXT NULL,
  notification_kind TEXT NULL
);
CREATE INDEX stripe_webhook_events_tenant_id ON stripe_webhook_events(tenant_id);
CREATE TABLE stripe_checkout_attempts (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  attempt_id TEXT NOT NULL,
  checkout_url TEXT NULL,
  expires_at TEXT NOT NULL
);
