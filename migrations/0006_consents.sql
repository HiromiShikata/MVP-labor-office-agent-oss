CREATE TABLE consents(client_id TEXT PRIMARY KEY REFERENCES clients(id), notice_version TEXT NOT NULL, consented_by TEXT NOT NULL, consented_at TEXT NOT NULL);
