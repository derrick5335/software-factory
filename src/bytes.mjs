/** Formats a byte count with a binary unit suffix. */
export function formatBytes(n) {
  if (n < 1024) return `${n} B`
  return `${Number((n / 1024).toFixed(1))} KB`
}
