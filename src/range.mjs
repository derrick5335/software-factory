/** Returns the integers from start to end, inclusive; empty when start > end. */
export function range(start, end) {
  const result = []
  for (let i = start; i <= end; i++) {
    result.push(i)
  }
  return result
}
