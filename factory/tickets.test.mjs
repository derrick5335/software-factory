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
  ['a ticket that waits for itself or a later one', reply({ ...ticket, after: [1] }, ticket)],
  ['an empty title', reply({ ...ticket, title: ' ' })],
]) test(`rejects ${name}`, () => assert.throws(() => parseTickets(text)))

test('kinds without a red test are called out before the person confirms', () => {
  assert.doesNotMatch(summary(parseTickets(reply(ticket))), /⚠/)
  for (const kind of ['refactor', 'test-refactor', 'chore']) assert.match(summary(parseTickets(reply({ ...ticket, kind }))), /⚠/)
})

test('a ticket can wait for earlier ones, and the person sees it', () => {
  const r = parseTickets(reply(ticket, ticket, { ...ticket, after: [1, 2, 1] }))
  assert.deepEqual(r.map(t => t.after), [[], [], [1, 2]])
  assert.match(summary(r), /^3\. .*等第 1、2 张落地/m)
})
test('every source issue needs a ticket, and every ticket a source issue', () => {
  const from = n => ({ ...ticket, from: n })
  assert.match(parseTickets(reply(from(7), from(8)), [7, 8])[1].body, /来自 #8$/)
  assert.throws(() => parseTickets(reply(from(7)), [7, 8]), /no ticket for issue 8/)
  assert.throws(() => parseTickets(reply(from(9)), [7]), /from must be one of 7/)
})
