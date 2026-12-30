import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

function ticketFor(t, event, { upperTest = false, issue, blockers = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ticket-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  cpSync(join(here, '..', 'evidence.json'), join(dir, 'evidence.json'))
  mkdirSync(join(dir, 'test/e2e'), { recursive: true })
  if (upperTest) writeFileSync(join(dir, 'test/e2e/a.test.mjs'), '')
  writeFileSync(join(dir, 'gh'), `#!/bin/sh
case "$*" in
  *blocked_by*) cat blockers ;;
  api*) cat issue ;;
  *) echo https://github.com/o/r/issues/42 ;;
esac
`)
  writeFileSync(join(dir, 'issue'), JSON.stringify(issue ?? null))
  writeFileSync(join(dir, 'blockers'), JSON.stringify(blockers))
  chmodSync(join(dir, 'gh'), 0o755)
  writeFileSync(join(dir, 'event'), JSON.stringify(event))
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_OUTPUT: join(dir, 'out'), GITHUB_REPOSITORY: 'o/r' }
  const r = spawnSync('node', [join(here, 'ticket.mjs'), 'event'], { cwd: dir, env, encoding: 'utf8' })
  const output = existsSync(env.GITHUB_OUTPUT) ? readFileSync(env.GITHUB_OUTPUT, 'utf8') : ''
  if (output) assert.match(output, new RegExp(`^ticket=.*\\nslot=\\d\\nchecklist=${Boolean(event.issue || event.inputs?.ticket)}\\n$`), 'issue text cannot add outputs, and only scheduled work skips the checklist')
  return { status: r.status, ticket: output && JSON.parse(output.split('\n')[0].slice('ticket='.length)) }
}

const issue = { title: 'x', body: 'a\nticket={"kind":"chore"}', state: 'open', user: { login: 'o' }, labels: [{ name: 'factory:fix' }, { name: 'contract-change' }] }
const labelled = { issue: { number: 3 }, label: { name: 'factory:fix' } }
const started = { inputs: { ticket: '3' } }

test('an issue becomes a ticket, and its text cannot inject outputs', t => {
  for (const event of [labelled, started]) {
    const { ticket } = ticketFor(t, event, { issue })
    assert.deepEqual(ticket, { number: 3, title: 'x', body: issue.body, kind: 'fix', contract: true, async: false })
  }
})
test('a ticket starts only when everything it waits for is completed', t => {
  const done = { number: 1, state: 'closed', state_reason: 'completed' }
  const runs = (...blockers) => ticketFor(t, started, { issue, blockers }).ticket !== ''
  assert.equal(runs(done), true)
  assert.equal(runs(done, { number: 2, state: 'open', state_reason: null }), false)
  assert.equal(runs({ number: 2, state: 'closed', state_reason: 'not_planned' }), false)
})
for (const [name, change] of [
  ['closed', { state: 'closed' }],
  ['written by someone else', { user: { login: 'stranger' } }],
  ['without a factory label', { labels: [] }],
]) test(`an issue ${name} does not start`, t => {
  assert.deepEqual(ticketFor(t, started, { issue: { ...issue, ...change } }), { status: 0, ticket: '' })
})
test('the two schedules open the two refactoring tickets', t => {
  const monday = ticketFor(t, { schedule: '0 18 * * 1' }, { upperTest: true }).ticket
  assert.deepEqual([monday.kind, monday.async, monday.number], ['test-refactor', true, 42])
  assert.match(monday.body, /test\/e2e\/a\.test\.mjs/)
  assert.equal(ticketFor(t, { schedule: '0 18 * * 4' }).ticket.kind, 'refactor')
})
test('no upper-layer tests means no ticket', t => {
  assert.deepEqual(ticketFor(t, { inputs: { kind: 'test-refactor' } }), { status: 0, ticket: '' })
})
test('an unknown schedule fails', t => assert.equal(ticketFor(t, { schedule: '* * * * *' }).status, 1))
