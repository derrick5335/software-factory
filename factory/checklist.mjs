// Before any code is written, the PO fills in this checklist and a person approves it.
// This file checks the evidence: every quote must really be in the source it names, and a bug must really be reproduced.
// Whether the conclusions are right is for the person to judge.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { acceptance, run } from './evidence.mjs'
import { parsePlan, TASK_RULES, TASKS } from './plan.mjs'

const ADR = 'docs/adr'
const RULES = { id: 'rules', title: '依据哪条原则、推动哪个目标、和旧决定是否冲突', ask: `the principle, the goal and the earlier decision that matter most here, and whether the tasks conflict with any of them`, needs: ['principles', 'goals', 'decisions'] }
const LESSONS = { id: 'lessons', title: '过去的失败经验，这次怎么规避', ask: 'the past failure closest to this ticket, and how this work avoids repeating it. If none is related, quote the closest one and say so', needs: ['lessons'] }
// needs: the kinds of source that must all be among the evidence. Without it, evidence is optional and the box stays open for the person.
const ITEMS = {
  fix: [
    { id: 'cause', title: '根因', ask: 'the root cause, as a chain from the symptom down to the code that causes it', needs: ['file'] },
    { id: 'why', title: '为什么是根因，不是表面原因', ask: 'why this is the root cause and not a symptom: what else you suspected, and what ruled it out', needs: ['file'] },
    { id: 'impact', title: '影响范围和回归风险', ask: 'what else uses this code or has the same fault, and what shows that the fix will not break it', needs: ['file'] },
    RULES,
    LESSONS,
  ],
  other: [
    { id: 'impact', title: '影响范围和回归风险', ask: 'what uses this, and what shows that behaviour stays the same', needs: ['file'] },
    RULES,
    LESSONS,
  ],
  feature: [
    { id: 'value', title: '解决什么问题，用户价值是什么，不做什么', ask: 'the problem, why it is worth solving for the user, and what is out of scope. If the ticket does not say why, say so; never invent a reason', needs: ['ticket'] },
    { id: 'simplest', title: '为什么已经最简', ask: 'the simpler options, including reusing what exists and doing nothing, and why each falls short. Nothing in the tasks may be removable', needs: ['file'] },
    { id: 'practice', title: '最佳实践依据', ask: 'the official documentation or established community practice that the solution follows. Open the page with curl and quote it in its own words', needs: ['url'] },
    { id: 'data', title: '是否改数据库', ask: 'whether a database or any stored data format changes, and if so why nothing simpler works' },
    RULES,
    LESSONS,
  ],
}
const itemsFor = kind => ITEMS[kind] ?? ITEMS.other
const NAMES = { file: 'a file', ticket: 'the ticket', url: 'an https page', principles: 'PRINCIPLES.md', goals: 'GOALS.md', decisions: `a file in ${ADR}/`, lessons: '"lessons"' }

// Code reads the principles, goals, decisions and past failures into the prompt, so this does not depend on the model.
const background = (repo, lessons) => ['PRINCIPLES.md', 'GOALS.md', ...readdirSync(join(repo, ADR)).map(f => `${ADR}/${f}`)]
  .map(f => `<source name="${f}">\n${readFileSync(join(repo, f), 'utf8')}</source>`).join('\n') + `\n<source name="lessons">\n${lessons || 'No failures yet: use "history" as the source.'}\n</source>`

export const prompt = (repo, kind, lessons) => `You are the Product Owner of one ticket. Before any developer starts, a person must approve your analysis. Read the code and run it. Edits you make here are thrown away. Reply with JSON only:
{${TASKS},${kind === 'fix' ? '"repro":{"file":"test/name.test.mjs","code":"..."},' : ''}"items":{${itemsFor(kind).map(i => `"${i.id}":{"claim":"...","evidence":[{"source":"...","quote":"..."}]}`).join(',')}}}

${TASK_RULES}
${kind === 'fix' ? '\n- repro: one new test file that fails an assertion because of the bug. It is run on the current code.' : ''}
${itemsFor(kind).map(i => `- ${i.id}: ${i.ask}.${i.needs ? ` Needs evidence from ${i.needs.map(n => NAMES[n]).join(' and from ')}.` : ''}`).join('\n')}

- claim: short and concrete, in the same language as the title of the ticket.
- evidence: short quotes that prove the claim${kind === 'feature' ? ', or [] where none is needed' : ''}. source is "ticket", "lessons", "history" (the git log), a file path in this repository, or an https URL. quote is copied from it word for word; a program looks it up.

${background(repo, lessons)}`

const plain = text => text.replace(/\s+/g, ' ').trim()
const page = html => html.replace(/<(script|style)\b[^]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(lt|gt|quot|nbsp|amp|#39|#x27);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', nbsp: ' ', amp: '&' })[e] ?? "'")

async function load(source, repo, ticket, lessons) {
  if (source === 'lessons') return { type: ['lessons'], text: lessons }
  if (source === 'ticket') return { type: ['ticket'], text: `${ticket.title}\n${ticket.body}` }
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28 })
  if (source === 'history') return { type: lessons ? ['history'] : ['history', 'lessons'], text: git('log', '--format=%h %s%n%b').stdout }
  if (/^https:\/\//.test(source)) {
    const r = await fetch(source, { signal: AbortSignal.timeout(20_000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return { type: ['url'], text: page(await r.text()) }
  }
  // Read through git, so a path cannot leave the repository.
  const r = git('show', `HEAD:${source}`)
  if (r.status !== 0) throw new Error('no such file in the repository')
  const special = { 'PRINCIPLES.md': 'principles', 'GOALS.md': 'goals' }[source] ?? (source.startsWith(`${ADR}/`) ? 'decisions' : undefined)
  return { type: ['file', special], text: r.stdout }
}

/** Returns { markdown, tasks }, or throws an error that can be fed back to the PO. `scratch` is a clean checkout to run the reproduction in. */
export async function review({ text, repo, isProtected, scratch, ticket, lessons = '', blob = '' }) {
  const answer = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  const filled = v => typeof v === 'string' && v.trim() !== ''
  const wrong = []
  const out = []
  let tasks = []
  try {
    tasks = parsePlan(text, isProtected)
  } catch (error) {
    wrong.push(error.message)
  }
  // A zero-width space keeps an @name in model text from notifying anyone.
  const safe = s => plain(s).replace(/@/g, '@\u200b')
  const fence = s => `\n\n  \`\`\`\`\n${s.trimEnd().replace(/^/gm, '  ')}\n  \`\`\`\`\n`

  if (ticket.kind === 'fix') {
    const rules = JSON.parse(readFileSync(join(repo, 'evidence.json'), 'utf8'))
    const { file, code } = answer.repro ?? {}
    if (!filled(file) || !filled(code)) wrong.push('repro: file and code are required')
    else if (/(^|\/)\.\.(\/|$)/.test(file) || !new RegExp(rules.testFiles).test(file) || !new RegExp(rules.specFiles).test(file) || existsSync(join(scratch, file))) wrong.push(`repro: "${file}" must be a new test file`)
    else {
      mkdirSync(dirname(join(scratch, file)), { recursive: true })
      writeFileSync(join(scratch, file), code)
      const r = run(rules, scratch, [file])
      if (r.pass) wrong.push('repro: the test passes on the current code, so it does not reproduce the bug')
      else if (!new RegExp(rules.assertion).test(r.output)) wrong.push(`repro: the test crashes instead of failing an assertion\n${r.output.slice(-2000)}`)
      else {
        const error = r.output.match(/^ *error: (?:\|-\n)?[^]*?(?=^ *code:)/m)?.[0] ?? r.output.slice(-1000)
        out.push(`- [x] **已复现**：这条测试在当前 main 上断言失败${fence(`// ${file}\n${code}`)}${fence(error)}`)
      }
    }
  }

  for (const { id, title, needs } of itemsFor(ticket.kind)) {
    const { claim, evidence } = answer.items?.[id] ?? {}
    if (!filled(claim) || !Array.isArray(evidence) || (needs && !evidence.length)) { wrong.push(`${id}: claim and evidence are required`); continue }
    const types = []
    const shown = []
    for (const { source, quote } of evidence) {
      try {
        if (!filled(source) || !filled(quote) || plain(quote).length < 6) throw new Error('source and a quote of at least 6 characters are required')
        const found = await load(source, repo, ticket, lessons)
        if (!plain(found.text).includes(plain(quote))) throw new Error('the quote is not in the source')
        types.push(...found.type)
        const first = quote.trim().split('\n')[0]
        const line = found.text.split('\n').findIndex(l => l.includes(first)) + 1
        const where = found.type[0] === 'file' ? `[${source}${line ? `:${line}` : ''}](${blob}/${source}${line ? `#L${line}` : ''})` : ({ ticket: '票', history: '提交历史', lessons: '失败记录' })[source] ?? source
        shown.push(`  - ${where}${fence(quote).replace(/^(?=.)/gm, '  ')}`)
      } catch (error) {
        wrong.push(`${id}: evidence "${source}": ${error.message}`)
      }
    }
    for (const need of needs ?? []) if (!types.includes(need)) wrong.push(`${id}: needs evidence from ${NAMES[need]}`)
    out.push(`- [${needs ? 'x' : ' '}] **${title}**：${safe(claim)}\n${shown.join('\n')}`)
  }
  if (wrong.length) throw new Error(wrong.join('\n'))
  const weak = ITEMS[ticket.kind] ? '' : `\n\n⚠ \`${ticket.kind}\` 的新测试不必先失败。如果行为会变，请拒绝。`
  const markdown = `## 开工前清单 #${ticket.number}

### 做什么

[${ticket.kind}] ${plain(ticket.title)}${weak}

${acceptance(ticket.body).map(c => `- ${c}`).join('\n')}

### 怎么做

${tasks.map(t => `- ${safe(t.title)}（${t.files.map(f => `\`${f}\``).join('、')}）：${safe(t.instructions)}`).join('\n')}

### 为什么

打勾表示证据由代码核对过：引文确实在出处里，复现确实失败。结论对不对由你判断。

${out.join('\n')}
`
  return { markdown, tasks }
}
