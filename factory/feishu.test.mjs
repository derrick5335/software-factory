import test from 'node:test'
import assert from 'node:assert/strict'
import { askCard, send } from './feishu.mjs'
import { clicks, decide } from './feishu-bot.mjs'

const ticket = { number: 7, title: 'add <is> wrong', body: '## 验收\n- 1 + 2 = 3' }
const where = { run: '9', attempt: '1', url: 'https://github.com/o/r/actions/runs/9' }
const form = card => card.body.elements.find(e => e.tag === 'form').elements
const text = card => card.body.elements[0].content

test('the start card shows the checklist without its quotes, two buttons and a reason', () => {
  const checklist = '## 开工前清单 #7\n\n### 做什么\n\n[fix] add\n\n- 1 + 2 = 3\n\n### 为什么\n\n- [x] **根因**：a * b <at id=all>\n  - src/add.mjs\n\n    ````\n    - secret quote\n    ````\n- [ ] **改数据库**：不改\n'
  const card = askCard('approve', ticket, checklist, where)
  assert.match(text(card), /\*\*做什么\*\*\n\[fix\] add\n- 1 \+ 2 = 3[^]*✅ 根因：a &#42; b &#60;at id=all&#62;\n⬜ 改数据库：不改$/)
  assert.doesNotMatch(text(card), /secret quote/)
  assert.deepEqual(form(card).map(e => e.name), ['reason', 'approved', 'rejected'])
  assert.deepEqual(form(card)[1].behaviors[0].value, { env: 'approve', state: 'approved', ...where, title: '#7 add <is> wrong' })
  assert.ok(Buffer.byteLength(JSON.stringify(askCard('approve', ticket, `- ${'长'.repeat(50_000)}`, where))) < 30_000)
})
test('the merge card shows the cases and the size of the change', () => {
  const patch = 'diff --git a/src/a.mjs b/src/a.mjs\n--- a/src/a.mjs\n+++ b/src/a.mjs\n@@ -1 +1,2 @@\n-old\n+new\n+more\n'
  assert.match(text(askCard('merge', ticket, patch, where)), /✅ 1 \+ 2 = 3[^]*- src\/a\.mjs（\+2 −1）/)
})

const settings = { FEISHU_APP_ID: 'a', FEISHU_APP_SECRET: 's', FEISHU_OPEN_ID: 'me' }
function feishu(...codes) {
  const sent = []
  const fetch = async (url, { body }) => {
    if (url.includes('/auth/')) return Response.json({ code: 0, tenant_access_token: 't' })
    sent.push(JSON.parse(body))
    return Response.json({ code: codes.shift() ?? 0, msg: 'm' })
  }
  return { sent, options: { fetch, wait: 0 } }
}
test('a refused card is sent again under the same uuid, then fails loudly', async () => {
  const once = feishu(230020)
  await send({ x: 1 }, 'u', settings, once.options)
  assert.deepEqual(once.sent.map(m => [m.receive_id, m.uuid, m.content]), Array(2).fill(['me', 'u', '{"x":1}']))
  await assert.rejects(send({}, 'u', settings, feishu(1, 1, 1).options), /Feishu \/im\/v1\/messages: 1 m/)
})

// A stand-in for gh that remembers what was posted.
function github({ attempt = 1, pending = [{ environment: { id: 5, name: 'approve' } }] } = {}) {
  const posted = []
  const call = (args, input) => {
    if (input) { posted.push(JSON.parse(input)); return '' }
    return JSON.stringify(args[1].endsWith('pending_deployments') ? pending : { run_attempt: attempt })
  }
  return { posted, call }
}
const value = { env: 'approve', state: 'rejected', ...where, title: 't' }
test('a click becomes a GitHub review with the reason', async () => {
  const g = github()
  assert.match((await decide(value, '太复杂', g.call)).header.title.content, /已拒绝开工/)
  assert.deepEqual(g.posted, [{ environment_ids: [5], state: 'rejected', comment: '太复杂' }])
})
test('an old card or a finished approval changes nothing', async () => {
  for (const [g, title] of [[github({ attempt: 2 }), /已过期/], [github({ pending: [] }), /不用再处理/], [github({ pending: [{ environment: { id: 6, name: 'merge' } }] }), /不用再处理/]]) {
    assert.match((await decide(value, '', g.call)).header.title.content, title)
    assert.deepEqual(g.posted, [])
  }
})

const click = (open_id = 'me') => ({ operator: { open_id }, action: { value, form_value: { reason: ' no ' } }, context: { open_message_id: 'm1' } })
const settled = () => new Promise(resolve => setTimeout(resolve, 20))
test('only the owner can decide, and a double click counts once', async () => {
  const log = []
  const handle = clicks({ owner: 'me', act: (v, reason) => { log.push(reason); return 'card' }, update: async (...a) => log.push(a), say: async () => log.push('say') })
  assert.equal(handle(click('stranger')).toast.type, 'error')
  await settled()
  assert.deepEqual(log, [])
  handle(click())
  handle(click())
  await settled()
  assert.deepEqual(log, ['no', ['m1', 'card']])
})
test('when GitHub refuses, the card stays and the owner is told', async () => {
  const log = []
  const handle = clicks({ owner: 'me', act: () => { throw new Error('HTTP 502') }, update: async () => log.push('update'), say: async t => log.push(t) })
  handle(click())
  await settled()
  assert.equal(log.length, 1)
  assert.match(log[0], /没有确认成功[^]*HTTP 502/)
})
