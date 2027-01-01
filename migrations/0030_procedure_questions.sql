CREATE TABLE procedure_questions(id TEXT PRIMARY KEY, procedure_case_id TEXT NOT NULL REFERENCES procedure_cases(id), field_key TEXT NOT NULL, question TEXT NOT NULL, answer TEXT, created_at TEXT NOT NULL);
CREATE INDEX procedure_questions_case ON procedure_questions(procedure_case_id);
