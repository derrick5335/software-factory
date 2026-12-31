// Runs on the owner's computer and answers the buttons of the Feishu cards. It opens a WebSocket to Feishu, so it needs no public address.
// Usage: npm run feishu   The first time it creates the Feishu app: open the link and confirm.
// It approves through `gh`, as the person logged in there. GitHub keeps the state, so it can stop and start at any time.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { doneCard } from './feishu.mjs'

const gh = (args, input) => new Promise((resolve, reject) => {
  const child = spawn('gh', args, { timeout: 60_000 })
  let out = ''
  let wrong = ''
  child.stdout.on('data', d => { out += d })
  child.stderr.on('data', d => { wrong += d })
  child.on('error', reject)
  child.on('close', code => code === 0 ? resolve(out) : reject(new Error(wrong.trim() || 'gh failed')))
  child.stdin.end(input)
})

/** Passes one click on to GitHub. Returns the card to show, and throws when GitHub did not take it. */
export async function decide({ env, state, run, attempt, url, title }, reason, call = gh) {
  const path = `repos/{owner}/{repo}/actions/runs/${Number(run)}`
  // A re-run can carry another checklist or patch than the one on this card.
  if (JSON.parse(await call(['api', path])).run_attempt !== Number(attempt)) return doneCard(`已过期 ${title}`, 'grey', '这次运行已经重跑过，请以新的卡片或 GitHub 为准。', url)
  const waiting = JSON.parse(await call(['api', `${path}/pending_deployments`])).find(d => d.environment.name === env)
  if (!waiting) return doneCard(`不用再处理 ${title}`, 'grey', '它已经不在等批准了，可能在 GitHub 上处理过。', url)
  await call(['api', '-X', 'POST', `${path}/pending_deployments`, '--input', '-'], JSON.stringify({ environment_ids: [waiting.environment.id], state, comment: reason || (state === 'approved' ? '在飞书上批准' : '没写原因') }))
  const step = env === 'merge' ? '合并' : '开工'
  return state === 'approved' ? doneCard(`已批准${step} ${title}`, 'green', reason, url) : doneCard(`已拒绝${step} ${title}`, 'red', reason || '没写原因', url)
}

/** The click handler. Feishu wants an answer within 3 seconds and GitHub can be slower, so the card changes afterwards. */
export function clicks({ owner, update, say, act = decide }) {
  const busy = new Set()
  return data => {
    const { value, form_value } = data.action
    if (data.operator.open_id !== owner) return { toast: { type: 'error', content: '只有仓库所有者能批准' } }
    const key = `${value.run}-${value.env}`
    if (busy.has(key)) return { toast: { type: 'info', content: '正在提交，请稍等' } }
    busy.add(key)
    setImmediate(async () => {
      try {
        await update(data.context.open_message_id, await act(value, form_value?.reason?.trim() ?? ''))
      } catch (error) {
        console.error(error)
        await say(`${value.title}：没有确认成功，请再点一次，或到 GitHub 上处理。\n${value.url}\n${error.message}`).catch(console.error)
      } finally {
        busy.delete(key)
      }
    })
    return { toast: { type: 'info', content: '已收到，正在提交到 GitHub' } }
  }
}

async function setUp(lark) {
  const { client_id, client_secret, user_info } = await lark.registerApp({
    appPreset: { name: '软件工厂' },
    createOnly: true,
    onQRCodeReady: ({ url }) => console.log(`用飞书扫码，或在浏览器里打开这个链接来创建机器人：\n${url}`),
  })
  if (!user_info?.open_id) throw new Error('Feishu did not return your open_id')
  const settings = { FEISHU_APP_ID: client_id, FEISHU_APP_SECRET: client_secret, FEISHU_OPEN_ID: user_info.open_id }
  // GitHub reads the secrets, this computer reads .env.
  for (const [name, value] of Object.entries(settings)) await gh(['secret', 'set', name], value)
  writeFileSync('.env', Object.entries(settings).map(([k, v]) => `${k}=${v}\n`).join(''), { mode: 0o600, flag: 'a' })
  return settings
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const lark = await import('@larksuiteoapi/node-sdk')
  await gh(['api', 'user']) // fail now, not at the first click
  const { FEISHU_APP_ID: appId, FEISHU_APP_SECRET: appSecret, FEISHU_OPEN_ID: owner } = process.env.FEISHU_APP_ID ? process.env : await setUp(lark)
  const client = new lark.Client({ appId, appSecret })
  const ok = async reply => { const r = await reply; if (r.code) throw new Error(`Feishu: ${r.code} ${r.msg}`) }
  const say = text => ok(client.im.v1.message.create({ params: { receive_id_type: 'open_id' }, data: { receive_id: owner, msg_type: 'text', content: JSON.stringify({ text }) } }))
  const update = (message_id, card) => ok(client.im.v1.message.patch({ path: { message_id }, data: { content: JSON.stringify(card) } }))
  await new lark.WSClient({
    appId,
    appSecret,
    onReady: () => console.log('已连上飞书，可以在卡片上批准了。关掉这个窗口就会停止接收点击。'),
    onError: error => { console.error(`连不上飞书：${error.message}`); process.exit(1) },
  }).start({ eventDispatcher: new lark.EventDispatcher({}).register({ 'card.action.trigger': clicks({ owner, update, say }) }) })
}
