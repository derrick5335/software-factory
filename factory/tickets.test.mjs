import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTickets, summary } from './tickets.mjs'

const ticket = { kind: 'fix', title: 'a\nb', body: 'why', acceptance: ['1 -> 2'] }
const reply = (...tickets) => '```json\n' + JSON.stringify({ tickets }) + '\n```'

test('a mixed request becomes one ticket per kind, each with acceptance', () => {
  const r = parseTickets(reply(ticket, { ...ticket, kind: 'feature' }))
  assert.deepEqual(r.map(t => t.kind), ['fix', 'feature'])
  assert.equal(r[0].title, 'a b')
  assert.match(r[0].body, /^## 验收\n- 1 -> 2$/m)
})
for (const [name, text] of [
  ['no JSON', 'sorry'],
  ['no tickets', reply()],
  ['an unknown kind', reply({ ...ticket, kind: 'hotfix' })],
  ['no acceptance', reply({ ...ticket, acceptance: [] })],
  ['an empty title', reply({ ...ticket, title: ' ' })],
]) test(`rejects ${name}`, () => assert.throws(() => parseTickets(text)))

test('kinds without a red test are called out before the person confirms', () => {
  assert.doesNotMatch(summary(parseTickets(reply(ticket))), /⚠/)
  for (const kind of ['refactor', 'test-refactor', 'chore']) assert.match(summary(parseTickets(reply({ ...ticket, kind }))), /⚠/)
})
