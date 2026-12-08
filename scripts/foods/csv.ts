type Row = Record<string, string>;

/**
 * Rows of a CSV file, keyed by its header. Quoted fields may hold commas, line breaks and `""`
 * for a quote. `keep` drops rows as they're read, so huge files don't fill memory.
 */
export function parseCsv(text: string, keep?: (row: Row) => boolean): Row[] {
  const rows: Row[] = [];
  let header: string[] | null = null;
  let fields: string[] = [];
  let field = '';
  let quoted = false;

  const endRow = () => {
    fields.push(field);
    field = '';
    if (!header) header = fields;
    else if (fields.length > 1 || fields[0] !== '') {
      const row: Row = {};
      header.forEach((name, i) => (row[name] = fields[i] ?? ''));
      if (!keep || keep(row)) rows.push(row);
    }
    fields = [];
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      fields.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else field += c;
  }
  if (field !== '' || fields.length) endRow();
  return rows;
}
