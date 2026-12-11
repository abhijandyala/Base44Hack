// Minimal CSV parser (quotes, escaped quotes, commas and newlines inside quotes).
export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const input = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]
    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') inQuotes = false
      else field += char
    } else if (char === '"') inQuotes = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

export const REQUIRED_HEADERS = ['product_key', 'question_text']
export const OPTIONAL_HEADERS = ['variant_key', 'source', 'source_record_id', 'shopper_ref', 'asked_at', 'source_url']

// Maps the file's header row onto the contract columns and returns a preview.
export function mapCsv(text) {
  const [header = [], ...body] = parseCsv(text)
  const columns = header.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'))
  const known = [...REQUIRED_HEADERS, ...OPTIONAL_HEADERS]
  const mapping = known.map((name) => ({ name, required: REQUIRED_HEADERS.includes(name), column: columns.indexOf(name) }))
  const missing = mapping.filter((m) => m.required && m.column === -1).map((m) => m.name)
  const ignored = header.filter((_, i) => !known.includes(columns[i]))
  const rows = body.map((cells) =>
    Object.fromEntries(mapping.filter((m) => m.column !== -1).map((m) => [m.name, (cells[m.column] ?? '').trim()])),
  )
  return { mapping, missing, ignored, rows }
}
