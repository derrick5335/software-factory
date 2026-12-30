/** "1:05" -> 65 */
export function parseDuration(text) {
  const parts = String(text).trim().split(':')
  if (parts.some((p) => p === '' || !/^\d+$/.test(p))) {
    throw new Error(`Invalid duration: ${text}`)
  }
  return parts.reduce((total, part) => total * 60 + Number(part), 0)
}
