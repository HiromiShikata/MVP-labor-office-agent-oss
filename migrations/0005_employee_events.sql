CREATE TABLE employee_events(id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id), employee_id TEXT NOT NULL REFERENCES employees(id), kind TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX employee_events_client ON employee_events(client_id);
