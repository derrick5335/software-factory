// Optional: sends the owner a Feishu card with buttons when a job waits for approval. The buttons are answered by feishu-bot.mjs.
// Usage: node factory/feishu.mjs approve|merge <ticket.json> <checklist.md or change.patch>
// env: FEISHU_APP_ID, FEISHU_APP_SECRET, FEISHU_OPEN_ID. Without them it does nothing.
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { acceptance } from './evidence.mjs'

const API = 'https://open.feishu.cn/open-apis'
const TITLES = { approve: '开工前，等你批准', merge: '合并前，等你批准' }
// A card holds at most 30 KB. The run page has everything.
const LIMIT = 6000

const escape = text => text.replace(/[<>*~]/g, c => `&#${c.codePointAt(0)};`)
const link = url => ({ tag: 'button', text: { tag: 'plain_text', content: '在 GitHub 上查看全部' }, type: 'text', behaviors: [{ type: 'open_url', default_url: url }] })
const plainCard = (title, template, elements) => ({ schema: '2.0', config: { update_multi: true }, header: { title: { tag: 'plain_text', content: title }, template }, body: { elements } })

/** The checklist without its quotes, which sit in indented code blocks. */
export const shorten = markdown => markdown.split('\n').filter(l => /^(#+ |- |⚠|\[)/.test(l))
  .map(l => l.startsWith('#') ? `\n**${l.replace(/^#+ /, '')}**` : escape(l.replace(/\*\*/g, '')).replace(/^- \[x\]/, '✅').replace(/^- \[ \]/, '⬜')).join('\n').trim()

const changes = (ticket, patch) => {
  const files = patch.split(/^diff --git /m).slice(1).map(part => {
    const count = sign => part.split('\n').filter(l => l.startsWith(sign) && !l.startsWith(sign.repeat(3))).length
    return `- ${escape(part.match(/ b\/(.+)$/m)[1])}（+${count('+')} −${count('-')}）`
  })
  return `**验收，每条都有通过的测试**\n${acceptance(ticket.body).map(c => `✅ ${escape(c)}`).join('\n')}\n\n**改动**\n${files.join('\n')}`
}

export function askCard(env, ticket, content, { run, attempt, url }) {
  const text = env === 'approve' ? shorten(content) : changes(ticket, content)
  const button = (state, label, type) => ({ tag: 'button', name: state, text: { tag: 'plain_text', content: label }, type, form_action_type: 'submit', behaviors: [{ type: 'callback', value: { env, state, run, attempt, url, title: `#${ticket.number} ${ticket.title}` } }] })
  return plainCard(`${TITLES[env]} #${ticket.number} ${ticket.title}`, 'orange', [
    { tag: 'markdown', content: text.length > LIMIT ? `${text.slice(0, LIMIT)}…` : text },
    { tag: 'form', name: 'review', elements: [
      { tag: 'input', name: 'reason', input_type: 'multiline_text', max_length: 1000, placeholder: { tag: 'plain_text', content: '拒绝时写理由，可以不写' } },
      button('approved', '批准', 'primary'),
      button('rejected', '拒绝', 'danger'),
    ] },
    link(url),
  ])
}
export const doneCard = (title, template, text, url) => plainCard(title, template, [...(text ? [{ tag: 'markdown', content: escape(text) }] : []), link(url)])

/** Feishu refuses with a code in the body, so HTTP 200 alone is not success. The uuid keeps a retry from sending the card twice. */
export async function send(card, uuid, { FEISHU_APP_ID, FEISHU_APP_SECRET, FEISHU_OPEN_ID }, { fetch = globalThis.fetch, wait = 5000 } = {}) {
  const post = async (path, body, token) => {
    const r = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
    const reply = await r.json()
    if (reply.code !== 0) throw new Error(`Feishu ${path.split('?')[0]}: ${reply.code} ${reply.msg}`)
    return reply
  }
  for (let i = 1; ; i++) {
    try {
      const { tenant_access_token } = await post('/auth/v3/tenant_access_token/internal', { app_id: FEISHU_APP_ID, app_secret: FEISHU_APP_SECRET })
      return await post('/im/v1/messages?receive_id_type=open_id', { receive_id: FEISHU_OPEN_ID, msg_type: 'interactive', content: JSON.stringify(card), uuid }, tenant_access_token)
    } catch (error) {
      if (i === 3) throw error
      console.log(`${error.message}, trying again`)
      await sleep(wait)
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [env, ticketPath, contentPath] = process.argv.slice(2)
  const { FEISHU_APP_ID, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt, GITHUB_SERVER_URL, GITHUB_REPOSITORY } = process.env
  if (!FEISHU_APP_ID) console.log('Feishu is not set up, nothing to send.')
  else {
    const url = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${run}`
    const card = askCard(env, JSON.parse(readFileSync(ticketPath, 'utf8')), readFileSync(contentPath, 'utf8'), { run, attempt, url })
    await send(card, `${run}-${attempt}-${env}`, process.env)
  }
}
