/** Formats a byte count with a binary unit suffix. */
export function formatBytes(n) {
  const units = ['B', 'KB', 'MB', 'GB']
  let u = 0
  while (n >= 1024 && u < units.length - 1) { n /= 1024; u++ }
  return `${u === 0 ? n : Number(n.toFixed(1))} ${units[u]}`
}
