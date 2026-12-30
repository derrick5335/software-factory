// Line: ticket -> PO plans -> Devs edit in parallel -> judge -> patch. Models only plan and edit files; every step is decided here.
// Usage: node factory/factory.mjs <ticket.json> <out.patch> [<approved checklist.md> <its tasks.json>]
//        node factory/factory.mjs --checklist <ticket.json> <out.md> <tasks.json> <lessons.txt>   the PO analyses, nobody edits
// env: PI_API_KEY, DEV_MODEL, PO_MODEL, PI_BIN
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prompt as checklistPrompt, review } from './checklist.mjs'
import { acceptance, check } from './evidence.mjs'
import { mapLimit, PARALLEL_DEVS, parsePlan, PO_PROMPT } from './plan.mjs'

const ATTEMPTS = 3
const analyse = process.argv[2] === '--checklist'
const [ticketPath, out, approved, approvedTasks /* or lessons */] = process.argv.slice(analyse ? 3 : 2)
const { PO_MODEL, DEV_MODEL, PI_API_KEY, PI_BIN = 'pi', PATH, HOME } = process.env
const repo = process.cwd()
const temp = mkdtempSync(join(tmpdir(), 'factory-'))
const sessions = join(temp, 'sessions')
const agentDir = join(temp, 'agent')

// Tokens per role: the point of the PO is to keep the expensive model's share small.
function report() {
  const total = { po: { calls: 0, input: 0, output: 0 }, dev: { calls: 0, input: 0, output: 0 } }
  for (const file of readdirSync(sessions, { recursive: true }).filter(f => f.endsWith('.jsonl'))) {
    const role = total[file.startsWith('po') ? 'po' : 'dev']
    for (const line of readFileSync(join(sessions, file), 'utf8').split('\n').filter(Boolean)) {
      const usage = JSON.parse(line).message?.usage
      if (usage) { role.calls++; role.input += usage.input + usage.cacheRead + usage.cacheWrite; role.output += usage.output }
    }
  }
  console.log(`USAGE ${JSON.stringify({ ...total, seconds: Math.round(process.uptime()) })}`)
}
const stop = message => {
  console.error(`STOPPED: ${message}`)
  // The report job writes the reason on the issue, where the next checklist has to read it. JSON keeps it on one line.
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `reason=${JSON.stringify(message.slice(0, 1500))}\n`)
  report()
  process.exit(1)
}

mkdirSync(sessions)
mkdirSync(agentDir)
copyFileSync(join(repo, 'factory', 'models.json'), join(agentDir, 'models.json'))
// Many Devs share one account, so a rate limit is normal: back off for up to about five minutes.
writeFileSync(join(agentDir, 'settings.json'), JSON.stringify({ retry: { maxRetries: 8, baseDelayMs: 2000, maxAgentDelayMs: 60000 } }))
const ticket = JSON.parse(readFileSync(ticketPath, 'utf8'))
const isProtected = file => new RegExp(JSON.parse(readFileSync(join(repo, 'evidence.json'), 'utf8')).protected).test(file)
const cases = acceptance(ticket.body ?? '')
if (!cases.length) stop('the issue has no list of cases under "## 验收" (or "## Acceptance")')
if (!PO_MODEL || !DEV_MODEL || !PI_API_KEY) stop('PO_MODEL, DEV_MODEL and PI_API_KEY must be set')

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.status !== 0) stop(`git ${args[0]}: ${r.stderr}`)
  return r.stdout
}
const worktree = (name, commit) => {
  const dir = join(temp, name)
  git(repo, 'worktree', 'add', '--quiet', '--detach', dir, commit)
  return dir
}

// One Pi process. The same session name continues the same conversation.
function pi({ name, model, cwd, prompt, resume = false, tools = [] }) {
  const args = ['-p', '--no-approve', '--no-extensions', '--no-skills', '--no-mcp', '--session-dir', join(sessions, name),
    '--model', model, ...tools, ...(resume ? ['--continue'] : []), '--', prompt]
  const env = { PATH, HOME, PI_API_KEY, PI_CODING_AGENT_DIR: agentDir, CI: '1', PI_OFFLINE: '1' }
  return new Promise(resolve => {
    const child = spawn(PI_BIN, args, { cwd, env, stdio: ['ignore', 'pipe', 'inherit'] })
    let text = ''
    child.stdout.on('data', d => { text += d })
    child.on('error', error => stop(`Pi did not start: ${error.message}`))
    child.on('close', code => {
      console.log(`[${name}] ${text.trim()}`)
      if (code !== 0) stop(`Pi (${name}) exited with ${code}`)
      resolve(text)
    })
  })
}

const rules = {
  fix: 'Add a test that fails an assertion on the old code and passes on yours.',
  feature: 'Add a test that fails on the old code and passes on yours.',
  refactor: 'Behaviour must not change. Add a test that pins down existing behaviour and passes on both the old and the new code, so import only modules that already exist. Do not change existing tests.',
  'test-refactor': 'Change only tests. The tests must not get weaker: mutation testing compares them.',
  chore: 'All tests must stay green. Add a test that checks the result.',
}
const brief = `Kind: ${ticket.kind}. ${rules[ticket.kind] ?? ''}
Put "#${ticket.number}" in the name of every test you add.${ticket.async ? '' : `
Every acceptance case below needs its own test, with the case id in the test name. The test must really check that case:
${cases.map((text, i) => `#${ticket.number}.${i + 1} ${text}`).join('\n')}`}
Do not edit existing tests to fit new code.
Test rules are in evidence.json. These files are off limits: evidence.json, PRINCIPLES.md, GOALS.md, package.json, stryker.config.json, factory/, .github/, .pi/.

# ${ticket.title}

${ticket.body}${approved && !analyse ? `\n\n# Approved by a person. Follow it.\n\n${readFileSync(approved, 'utf8')}` : ''}`

const base = git(repo, 'rev-parse', 'HEAD').trim()
const work = worktree('work', base)
let feedback = ''
const rejected = [] // every reason, not only the last one, goes into the failure record

async function makePlan(attempt) {
  // The person approved these tasks, so the first attempt needs no new plan.
  if (attempt === 1 && approvedTasks) return JSON.parse(readFileSync(approvedTasks, 'utf8'))
  let prompt = `${PO_PROMPT}\n\n${brief}`
  if (attempt > 1) prompt += `\n\n${feedback}\n\nEarlier edits are already in the directory. Plan only what is still needed.`
  for (let i = 1; ; i++) {
    const reply = await pi({ name: 'po', model: PO_MODEL, cwd: work, prompt, resume: i > 1, tools: ['--tools', 'read,grep,find,ls'] })
    try {
      return parsePlan(reply, isProtected)
    } catch (error) {
      if (i === ATTEMPTS) stop(`no valid plan: ${error.message}`)
      prompt = `Your plan was rejected: ${error.message}\nReply again with JSON only.`
    }
  }
}

if (analyse) {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY } = process.env
  const lessons = readFileSync(approvedTasks, 'utf8').slice(0, 20_000).trim()
  let prompt = `${checklistPrompt(repo, ticket.kind, lessons)}\n\n${brief}`
  for (let i = 1; ; i++) {
    const text = await pi({ name: 'po', model: PO_MODEL, cwd: work, prompt, resume: i > 1 })
    try {
      const { markdown, tasks } = await review({ text, repo, isProtected, scratch: worktree(`repro-${i}`, base), ticket, lessons, blob: `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/blob/${base}` })
      writeFileSync(out, markdown)
      writeFileSync(approved, JSON.stringify(tasks))
      report()
      process.exit(0)
    } catch (error) {
      console.log(`REJECTED: ${error.message}`)
      rejected.push(error.message.slice(0, 450))
      if (i === ATTEMPTS) stop(`no valid checklist:\n${rejected.join('\n')}`)
      prompt = `Your checklist was rejected:\n${error.message}\nReply again with the whole JSON only.`
    }
  }
}

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  console.log(`--- attempt ${attempt}/${ATTEMPTS}`)
  const tasks = await makePlan(attempt)
  git(work, 'add', '-A')
  git(work, '-c', 'user.name=factory', '-c', 'user.email=factory@localhost', 'commit', '--quiet', '--allow-empty', '--no-verify', '-m', `attempt ${attempt}`)
  const start = git(work, 'rev-parse', 'HEAD').trim()
  const team = tasks.map(t => `- ${t.title}: ${t.files.join(', ')}`).join('\n')

  let ignored = []
  const patches = await mapLimit(tasks, PARALLEL_DEVS, async (task, i) => {
    const name = `dev-${attempt}-${i + 1}`
    const cwd = worktree(name, start)
    const scope = `\n\nYou are one of ${tasks.length} developers working in parallel:\n${team}\n\nYour task: ${task.title}\n${task.instructions}\n\nYou may only touch: ${task.files.join(', ')}. Other edits are thrown away. Tests that need another developer's files can fail here; that is fine.`
    await pi({ name, model: DEV_MODEL, cwd, prompt: `Do this work by editing files in the current directory. Do not commit.\n${brief}${scope}${feedback && `\n\n${feedback}`}` })
    git(cwd, 'add', '-A')
    const changed = git(cwd, 'diff', '--cached', '--no-renames', '--name-only', '-z', start).split('\0').filter(Boolean)
    const mine = changed.filter(f => task.files.includes(f))
    ignored.push(...changed.filter(f => !mine.includes(f)))
    return mine.length ? git(cwd, 'diff', '--cached', '--binary', '--no-renames', start, '--', ...mine.map(f => `:(literal)${f}`)) : ''
  })
  // Every file has one owner, so the patches cannot conflict.
  for (const [i, patch] of patches.entries()) {
    if (!patch) continue
    const file = join(temp, `dev-${attempt}-${i + 1}.patch`)
    writeFileSync(file, patch)
    git(work, 'apply', '--index', '--whitespace=nowarn', file)
  }

  writeFileSync(out, git(work, 'diff', '--cached', '--binary', '--no-renames', base))
  const result = check({ repo, patch: out, ticket })
  console.log(result.ok ? `PASS (${result.evidence}) devs=${tasks.length}` : `REJECTED: ${result.reason}`)
  if (result.ok) { report(); process.exit(0) }
  rejected.push(result.reason.slice(0, 450))
  if (result.needsHuman) stop(`a person must decide: ${rejected.at(-1)}\nTo accept changed behaviour, add the "contract-change" label and re-apply the factory label.`)
  feedback = `The checker rejected the work so far:\n${result.reason}${ignored.length ? `\nEdits outside the plan were thrown away: ${ignored.join(', ')}` : ''}\nFix it. The same rules apply.`
}
stop(`no evidence after ${ATTEMPTS} attempts:\n${rejected.join('\n')}`)
