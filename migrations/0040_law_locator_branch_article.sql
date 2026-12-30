UPDATE evidence
SET locator = substr(locator, 1, instr(locator, 'の') - 1)
  || '条'
  || substr(locator, instr(locator, 'の'), instr(locator, '条') - instr(locator, 'の'))
  || substr(locator, instr(locator, '条') + 1)
WHERE kind = 'law' AND locator GLOB '第[0-9]*の[0-9]*条*';
INSERT INTO evidence_fts(evidence_fts) VALUES ('rebuild');
