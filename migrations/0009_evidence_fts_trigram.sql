DROP TRIGGER IF EXISTS evidence_ai;
DROP TABLE IF EXISTS evidence_fts;
CREATE VIRTUAL TABLE evidence_fts USING fts5(title, body, locator, content='evidence', content_rowid='rowid', tokenize='trigram');
CREATE TRIGGER evidence_ai AFTER INSERT ON evidence BEGIN INSERT INTO evidence_fts(rowid,title,body,locator) VALUES(new.rowid,new.title,new.body,new.locator); END;
INSERT INTO evidence_fts(rowid,title,body,locator) SELECT rowid,title,body,locator FROM evidence;
