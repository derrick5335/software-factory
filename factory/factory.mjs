// Line: ticket -> Pi -> judge -> patch. Pi only edits files; every step after it is decided here.
// Usage: node factory/factory.mjs <event.json> <out.patch>   env: PI_MODEL, PI_API_KEY, PI_BIN
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check } from './evidence.mjs'

const ATTEMPTS = 3
const [eventPath, out] = process.argv.slice(2)
const stop = message => { console.error(`STOPPED: ${message}`); process.exit(1) }

const { issue, label } = JSON.parse(readFileSync(eventPath, 'utf8'))
const kind = label.name.replace(/^factory:/, '')
const allowContractChange = issue.labels.some(l => l.name === 'contract-change')
if (!/^#+\s*(验收|acceptance)/im.test(issue.body ?? '')) stop('the issue has no "## 验收" (or "## Acceptance") section')
const { PI_MODEL, PI_API_KEY, PI_BIN = 'pi', PATH, HOME } = process.env
if (!PI_MODEL || !PI_API_KEY) stop('PI_MODEL and PI_API_KEY must be set')

const repo = process.cwd()
const temp = mkdtempSync(join(tmpdir(), 'factory-'))
const work = join(temp, 'work')
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.status !== 0) stop(`git ${args[0]}: ${r.stderr}`)
  return r.stdout
}
const base = git(repo, 'rev-parse', 'HEAD').trim()
git(repo, 'worktree', 'add', '--quiet', '--detach', work, base)
const agentDir = join(temp, 'agent')
mkdirSync(agentDir)
copyFileSync(join(repo, 'factory', 'models.json'), join(agentDir, 'models.json'))

const rules = {
  fix: 'Add a test that fails an assertion on the old code and passes on yours.',
  feature: 'Add a test that fails on the old code and passes on yours.',
  refactor: 'Do not change any test.',
  'test-refactor': 'Change only tests.',
  chore: 'All tests must stay green.',
}
let prompt = `Resolve this ticket by editing files in the current directory. Do not commit.
Kind: ${kind}. ${rules[kind] ?? ''} Do not edit existing tests to fit your code.
Test rules are in evidence.json; that file, AGENTS.md, factory/ and .github/ are off limits.

# ${issue.title}

${issue.body}`

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  console.log(`--- attempt ${attempt}/${ATTEMPTS}`)
  const args = ['-p', '--no-approve', '--no-extensions', '--no-skills', '--no-mcp', '--session-dir', join(temp, 'sessions'),
    '--model', PI_MODEL, ...(attempt > 1 ? ['--continue'] : []), '--', prompt]
  const pi = spawnSync(PI_BIN, args, { cwd: work, stdio: ['ignore', 'inherit', 'inherit'], env: { PATH, HOME, PI_API_KEY, PI_CODING_AGENT_DIR: agentDir, CI: '1', PI_OFFLINE: '1' } })
  if (pi.status !== 0) stop(`Pi exited with ${pi.status ?? pi.error}`)

  // Pi may or may not have committed; the difference from base is what counts.
  git(work, 'add', '-A')
  writeFileSync(out, git(work, 'diff', '--cached', '--binary', '--no-renames', base))
  const result = check({ repo, patch: out, kind, allowContractChange })
  if (result.ok) {
    console.log(`PASS (${result.evidence})`)
    process.exit(0)
  }
  console.log(`REJECTED: ${result.reason}`)
  if (result.needsHuman) stop('a person must decide. To accept changed behaviour, add the "contract-change" label and re-apply the factory label.')
  prompt = `The checker rejected your change:\n\n${result.reason}\n\nFix it. The same rules apply.`
}
stop(`no evidence after ${ATTEMPTS} attempts`)
