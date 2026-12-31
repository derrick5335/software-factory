/** Returns the integers from start to end, inclusive; empty when start > end. */
export function range(start, end) {
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i);
}
