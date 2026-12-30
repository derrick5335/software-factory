import { parseDuration } from './parse-duration.mjs'
import { stats } from './stats.mjs'
import { formatDuration } from './duration.mjs'
import { table } from './table.mjs'

/** ["1:00","2:01"] -> "min   1:00\nmax   2:01\nmean  1:31" */
export function report(texts) {
  const seconds = texts.map(parseDuration)
  const { min, max, mean } = stats(seconds)
  const rows = [
    ['min', formatDuration(min)],
    ['max', formatDuration(max)],
    ['mean', formatDuration(Math.round(mean))],
  ]
  return table(rows)
}
