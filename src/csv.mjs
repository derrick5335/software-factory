/**
 * CSV read/write helpers.
 *
 * Rows are arrays of strings. `parseCsv` parses RFC 4180-style CSV
 * (quoted fields may contain commas, newlines and doubled quotes);
 * `toCsv` serializes rows, quoting only when necessary.
 */

/**
 * Parse CSV text into an array of rows (each row is an array of strings).
 * Accepts LF and CRLF line endings; a trailing newline does not produce
 * an empty row. Empty input yields an empty array.
 *
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  if (text === '') return []

  const rows = []
  let row = []
  let field = ''
  let i = 0
  let fieldQuoted = false

  const endField = () => {
    row.push(field)
    field = ''
    fieldQuoted = false
  }
  const endRow = () => {
    endField()
    rows.push(row)
    row = []
  }

  while (i < text.length) {
    const ch = text[i]

    if (ch === '"' && field === '' && !fieldQuoted) {
      // Quoted field: consume until the closing quote.
      fieldQuoted = true
      i++
      while (i < text.length) {
        const c = text[i]
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"'
            i += 2
          } else {
            i++
            break
          }
        } else {
          field += c
          i++
        }
      }
      continue
    }

    if (ch === ',') {
      endField()
      i++
      continue
    }

    if (ch === '\r' || ch === '\n') {
      i++
      if (ch === '\r' && text[i] === '\n') i++
      endRow()
      continue
    }

    field += ch
    i++
  }

  // Final row without a trailing newline.
  if (field !== '' || fieldQuoted || row.length > 0) endRow()

  return rows
}

/**
 * Serialize rows to CSV text. Fields containing a comma, double quote,
 * newline or carriage return are wrapped in double quotes with inner
 * quotes doubled. Rows are joined with LF. Empty input yields an empty string.
 *
 * @param {string[][]} rows
 * @returns {string}
 */
export function toCsv(rows) {
  return rows
    .map((row) =>
      row
        .map((field) => {
          if (/[",\n\r]/.test(field)) {
            return '"' + field.replaceAll('"', '""') + '"'
          }
          return field
        })
        .join(','),
    )
    .join('\n')
}
