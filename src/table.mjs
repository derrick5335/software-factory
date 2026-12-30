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
  const widths = [];
  for (let c = 0; c < columnCount; c++) {
    let width = 0;
    for (const row of rows) {
      const cell = row[c] ?? '';
      if (cell.length > width) width = cell.length;
    }
    widths.push(width);
  }

  const lines = rows.map((row) => {
    const parts = [];
    for (let c = 0; c < columnCount; c++) {
      const cell = row[c] ?? '';
      parts.push(c === columnCount - 1 ? cell : cell.padEnd(widths[c]));
    }
    return parts.join('  ').replace(/\s+$/, '');
  });

  return lines.join('\n');
}
