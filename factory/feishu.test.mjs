// Runs the script inside feishu.yml against a local server that answers like Feishu.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'

const script = readFileSync(new URL('../.github/workflows/feishu.yml', import.meta.url), 'utf8').match(/- run: \|\n([^]*?)\n {8}env:/)[1].replace(/^ {10}/gm, '')

async function send(t, reply, text = 'x') {
  const got = []
  const server = createServer(async (req, res) => {
    got.push(JSON.parse((await req.toArray()).join('')))
    res.end(reply)
  }).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const FEISHU_WEBHOOK = reply === undefined ? '' : `http://127.0.0.1:${server.address().port}/hook`
  const child = spawn('bash', ['-e', '-c', script], { env: { PATH: process.env.PATH, FEISHU_WEBHOOK, TEXT: text }, stdio: 'ignore' })
  const [code] = await once(child, 'close')
  return { ok: code === 0, got }
}

test('without the webhook nothing is sent and nothing fails', async t => {
  assert.deepEqual(await send(t), { ok: true, got: [] })
})
test('the message is the text body Feishu asks for, whatever the title contains', async t => {
  const text = '等你批准 #1 "a" $(b) \\ \nhttps://example.com'
  assert.deepEqual(await send(t, '{"code":0,"msg":"success"}', text), { ok: true, got: [{ msg_type: 'text', content: { text: `软件工厂 ${text}` } }] })
})
test('a refusal or an empty reply is an error, even with HTTP 200', async t => {
  assert.equal((await send(t, '{"code":19024,"msg":"Key Words Not Found"}')).ok, false)
  assert.equal((await send(t, '')).ok, false)
})
