/** Formats a ratio as a percentage string. */
export function formatPercent(n) {
  const pct = n * 100
  const formatted = Number.isInteger(pct) ? String(pct) : String(Number(pct.toFixed(1)))
  return `${formatted}%`
}
