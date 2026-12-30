/** Formats a ratio as a percentage string. */
export function formatPercent(n) {
  return `${Number((n * 100).toFixed(1))}%`
}
