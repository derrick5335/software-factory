/** Formats a byte count with a binary unit suffix. */
export function formatBytes(n) {
  if (n < 1024) return `${n} B`
  const kb = n / 1024
  const formatted = Number.isInteger(kb) ? String(kb) : String(Number(kb.toFixed(1)))
  return `${formatted} KB`
}
