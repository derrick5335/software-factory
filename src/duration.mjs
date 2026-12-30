/** 90 -> "1:30" */
export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${seconds % 60}`
}
