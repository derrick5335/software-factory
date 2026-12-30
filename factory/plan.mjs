// The PO proposes how to split a ticket; this decides whether the split is safe to run in parallel.
import { posix } from 'node:path'

export const MAX_TASKS = 8
// One model account serves every ticket. Tickets build in SLOTS queues, each with at most PARALLEL_DEVS Devs: 4 at once in total.
export const SLOTS = 2
export const PARALLEL_DEVS = 2

export const TASKS = '"tasks":[{"title":"...","files":["path/to/file"],"instructions":"..."}]'
export const TASK_RULES = `tasks split the work for developers who run in parallel and cannot see each other's edits.
- files: every file the task may create, change or delete. No file may appear in two tasks.
- Prefer one task. Split only when parts are truly independent, at most ${MAX_TASKS} tasks.
- instructions: what to do, with exact names, signatures and expected values, so that the parts fit together.
- Include the tests the ticket needs. A test and the code it covers may be in different tasks.`

export const PO_PROMPT = `You are the Product Owner of one ticket. Read the code. Do not write code. Reply with JSON only:
{${TASKS}}

${TASK_RULES}`

/** Returns the tasks, or throws an error that can be fed back to the PO. */
export function parsePlan(text, isProtected) {
  const { tasks } = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  if (!Array.isArray(tasks) || !tasks.length || tasks.length > MAX_TASKS) throw new Error(`"tasks" must hold 1 to ${MAX_TASKS} tasks`)
  const owner = new Map()
  return tasks.map(({ title, files, instructions }, i) => {
    if (![title, instructions].every(v => typeof v === 'string' && v.trim())) throw new Error(`task ${i + 1}: title and instructions are required`)
    if (!Array.isArray(files) || !files.length) throw new Error(`task ${i + 1}: files must not be empty`)
    for (const file of files) {
      if (typeof file !== 'string' || posix.normalize(file) !== file || /^(\/|\.\.?(\/|$))|\/$/.test(file)) throw new Error(`task ${i + 1}: "${file}" is not a plain relative file path`)
      if (isProtected(file)) throw new Error(`task ${i + 1}: ${file} is off limits`)
      if (owner.has(file)) throw new Error(`${file} is in task ${owner.get(file)} and task ${i + 1}; each file needs exactly one owner`)
      owner.set(file, i + 1)
    }
    return { title, files, instructions }
  })
}

/** Like Promise.all over items, with at most `limit` running. Results keep the order of the items. */
export async function mapLimit(items, limit, run) {
  const results = []
  const queue = items.entries()
  await Promise.all(Array.from({ length: limit }, async () => {
    for (const [i, item] of queue) results[i] = await run(item, i)
  }))
  return results
}
