/**
 * Format a 2D array of strings as an aligned table.
 *
 * Each column is left-aligned and padded to the width of the widest cell
 * in that column. Columns are joined by exactly two spaces, rows by "\n".
 * Every line has its trailing whitespace removed, so rows whose last cells
 * are empty strings produce no trailing spaces. Leading whitespace is kept.
 *
 * @param {string[][]} rows
 * @returns {string}
 */
export function table(rows) {
  if (rows.length === 0) return '';

  const columnCount = Math.max(...rows.map((row) => row.length));
  const widths = Array.from({ length: columnCount }, (_, c) =>
    Math.max(...rows.map((row) => (row[c] ?? '').length)),
  );
  const lines = rows.map((row) =>
    Array.from({ length: columnCount }, (_, c) =>
      c === columnCount - 1 ? (row[c] ?? '') : (row[c] ?? '').padEnd(widths[c]),
    )
      .join('  ')
      .replace(/\s+$/, ''),
  );
  return lines.join('\n');
}
