// Turns the GitHub event into one ticket. Scheduled runs write their own ticket, from a fixed text.
// Usage: node factory/ticket.mjs <event.json>   Appends ticket=<json>, slot=<n> and checklist=<bool> to $GITHUB_OUTPUT, or nothing when there is no work
// or the ticket still waits for another one.
import { spawnSync } from 'node:child_process'
import { appendFileSync, readdirSync, readFileSync } from 'node:fs'
import { SLOTS } from './plan.mjs'

const event = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const rules = JSON.parse(readFileSync('evidence.json', 'utf8'))
let ticket

function gh(...args) {
  const r = spawnSync('gh', args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

const number = event.issue?.number ?? event.inputs?.ticket
if (number) {
  // Read again: a waiting ticket is started later, by the ticket it waited for.
  const [owner] = process.env.GITHUB_REPOSITORY.split('/')
  const url = `repos/${process.env.GITHUB_REPOSITORY}/issues/${Number(number)}`
  const { title, body, state, user, labels } = JSON.parse(gh('api', url))
  const names = labels.map(l => l.name)
  const kinds = names.filter(n => n.startsWith('factory:'))
  const waiting = JSON.parse(gh('api', `${url}/dependencies/blocked_by?per_page=100`)).filter(b => b.state_reason !== 'completed')
  if (kinds.length > 1) throw new Error(`#${number} has more than one factory label`)
  if (state !== 'open' || user.login !== owner || !kinds.length) console.log(`#${number} is not an open, labelled ticket of the owner, nothing to do.`)
  else if (waiting.length) console.log(`#${number} waits for ${waiting.map(b => `#${b.number}`).join(', ')}.`)
  else ticket = { number: Number(number), title, body: body ?? '', kind: kinds[0].replace(/^factory:/, ''), contract: names.includes('contract-change'), async: false }
} else {
  const kind = event.inputs?.kind ?? { '0 18 * * 1': 'test-refactor', '0 18 * * 4': 'refactor' }[event.schedule]
  const upper = readdirSync('.', { recursive: true }).filter(f => new RegExp(rules.upperTests).test(f) && new RegExp(rules.specFiles).test(f))
  const text = {
    'test-refactor': {
      title: '用例重构：把上层用例移到下层',
      body: `上层用例：${upper.join('、')}\n\n选一个可以由更低层测试覆盖的上层用例。先写下层测试，再删掉它。上层仍有独特价值的用例保留。\n\n## 验收\n- 上层用例数量减少\n- 没被测出的变异不增加\n- 产品代码不变`,
    },
    refactor: {
      title: '代码重构：缩减产品代码',
      body: '在不改变行为的前提下缩减 `src/` 的代码：删重复、删无用分支、用标准库代替手写。不要靠压缩格式、缩短命名或删注释来凑数。\n\n## 验收\n- 改动文件的代码行数和字符数都减少\n- 原有测试不改且全部通过\n- 没被测出的变异不增加',
    },
  }[kind]
  if (!text) throw new Error(`no scheduled work for "${kind}"`)
  if (kind === 'test-refactor' && !upper.length) console.log('No upper-layer tests, nothing to do.')
  else {
    const created = gh('issue', 'create', '--title', text.title, '--body', text.body)
    ticket = { number: Number(created.split('/').pop()), ...text, kind, contract: false, async: true }
  }
}
if (ticket) appendFileSync(process.env.GITHUB_OUTPUT, `ticket=${JSON.stringify(ticket)}\nslot=${ticket.number % SLOTS}\nchecklist=${['fix', 'feature'].includes(ticket.kind)}\n`)
