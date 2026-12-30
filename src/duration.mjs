/** 90 -> "1:30", 3661 -> "1:01:01" */
export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
  }
  const hours = Math.floor(minutes / 60)
  const restMinutes = minutes % 60
  return `${hours}:${String(restMinutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
