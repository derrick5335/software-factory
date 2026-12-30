import { range } from './range.mjs'

/** Returns up to `size` consecutive page numbers centered on `current`, clamped to [1, total]. */
export function pageNumbers(current, total, size) {
  const start = Math.max(1, Math.min(current - Math.floor((size - 1) / 2), total - size + 1))
  const end = Math.min(total, start + size - 1)
  return range(start, end)
}
