import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

function ticketFor(t, event, upperTest = false) {
  const dir = mkdtempSync(join(tmpdir(), 'ticket-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  cpSync(join(here, '..', 'evidence.json'), join(dir, 'evidence.json'))
  mkdirSync(join(dir, 'test/e2e'), { recursive: true })
  if (upperTest) writeFileSync(join(dir, 'test/e2e/a.test.mjs'), '')
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\necho https://github.com/o/r/issues/42\n')
  chmodSync(join(dir, 'gh'), 0o755)
  writeFileSync(join(dir, 'event'), JSON.stringify(event))
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_OUTPUT: join(dir, 'out') }
  const r = spawnSync('node', [join(here, 'ticket.mjs'), 'event'], { cwd: dir, env, encoding: 'utf8' })
  const output = existsSync(env.GITHUB_OUTPUT) ? readFileSync(env.GITHUB_OUTPUT, 'utf8') : ''
  if (output) assert.match(output, /^ticket=.*\nslot=\d\n$/, 'issue text cannot add outputs')
  return { status: r.status, ticket: output && JSON.parse(output.split('\n')[0].slice('ticket='.length)) }
}

test('an issue becomes a ticket, and its text cannot inject outputs', t => {
  const issue = { number: 3, title: 'x', body: 'a\nticket={"kind":"chore"}', labels: [{ name: 'contract-change' }] }
  const { ticket } = ticketFor(t, { issue, label: { name: 'factory:fix' } })
  assert.deepEqual(ticket, { number: 3, title: 'x', body: issue.body, kind: 'fix', contract: true, async: false })
})
test('the two schedules open the two refactoring tickets', t => {
  const monday = ticketFor(t, { schedule: '0 18 * * 1' }, true).ticket
  assert.deepEqual([monday.kind, monday.async, monday.number], ['test-refactor', true, 42])
  assert.match(monday.body, /test\/e2e\/a\.test\.mjs/)
  assert.equal(ticketFor(t, { schedule: '0 18 * * 4' }).ticket.kind, 'refactor')
})
test('no upper-layer tests means no ticket', t => {
  assert.deepEqual(ticketFor(t, { inputs: { kind: 'test-refactor' } }), { status: 0, ticket: '' })
})
test('an unknown schedule fails', t => assert.equal(ticketFor(t, { schedule: '* * * * *' }).status, 1))
