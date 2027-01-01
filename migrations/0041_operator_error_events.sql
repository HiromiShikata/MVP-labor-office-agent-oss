CREATE TABLE operator_http_error_events (
  id TEXT PRIMARY KEY,
  occurred_at TEXT NOT NULL,
  route_kind TEXT NOT NULL,
  error_kind TEXT NOT NULL,
  sent_at TEXT NULL,
  claim_id TEXT NULL
);
CREATE INDEX operator_http_error_events_sent_at_idx ON operator_http_error_events(sent_at);
