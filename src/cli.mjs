#!/usr/bin/env node
import { formatDuration } from './duration.mjs'

const arg = process.argv[2]
const seconds = Number(arg)

if (arg === undefined || Number.isNaN(seconds)) {
  process.stderr.write('usage: node src/cli.mjs <seconds>\n')
  process.exit(1)
}

console.log(formatDuration(seconds))
