type CsvRecord = { fields: string[]; line: number };

export function parseCsvWithLineNumbers(text: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;
  let hasContent = false;
  let index = 0;
  let physicalLine = 1;
  let recordLine = 1;
  while (index < text.length) {
    const char = text[index] ?? "";
    if ((char === "\r" || char === "\n") && !(char === "\n" && text[index - 1] === "\r")) physicalLine += 1;
    if (inQuotes) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 2;
        continue;
      }
      if (char === '"') {
        inQuotes = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      hasContent = true;
      index += 1;
      continue;
    }
    if (char === ",") {
      record.push(field);
      field = "";
      hasContent = true;
      index += 1;
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      record.push(field);
      records.push({ fields: record, line: recordLine });
      record = [];
      field = "";
      hasContent = false;
      recordLine = physicalLine;
      index += 1;
      continue;
    }
    field += char;
    hasContent = true;
    index += 1;
  }
  if (hasContent || record.length > 0 || field !== "") {
    record.push(field);
    records.push({ fields: record, line: recordLine });
  }
  return records;
}

export function parseCsv(text: string): string[][] {
  return parseCsvWithLineNumbers(text).map((record) => record.fields);
}
