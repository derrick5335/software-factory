import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prompt, review } from './checklist.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const SOURCE = 'export const add = (a, b) => a * b\n'
const body = '收银员算错钱。\n\n## 验收\n- 1 + 2 = 3'
const e = (source, quote) => ({ claim: '说明', evidence: [{ source, quote }] })
const code = e('src/add.mjs', '(a, b) => a * b')
const past = e('lessons', 'rounding was wrong')
const quotes = pairs => ({ claim: '说明', evidence: pairs.map(([source, quote]) => ({ source, quote })) })
const RULE = [['PRINCIPLES.md', 'keep it simple'], ['GOALS.md', 'few repairs'], ['docs/adr/1.md', 'never use floats']]
const rules = quotes(RULE)
const repro = expected => ({ file: 'test/new.test.mjs', code: `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { add } from '../src/add.mjs'\ntest('adds', () => assert.equal(add(1, 2), ${expected}))\n` })
const tasks = [{ title: '修正 add', files: ['src/add.mjs', 'test/new.test.mjs'], instructions: 'use +' }]
const fix = { tasks, repro: repro(3), items: { cause: code, why: code, impact: code, rules, lessons: past } }
const feature = { tasks, items: { value: e('ticket', '收银员算错钱'), simplest: code, practice: e('https://docs.example/add', 'a < b is "fine"'), data: { claim: '不改', evidence: [] }, rules, lessons: past } }

const judge = async (...args) => (await answerOf(...args)).markdown
async function answerOf(t, kind, answer, lessons = '#3 Stopped: rounding was wrong') {
  const root = mkdtempSync(join(tmpdir(), 'checklist-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  t.mock.method(globalThis, 'fetch', async url => url.endsWith('/add')
    ? new Response('<p>a &lt; b <b>is</b>\n &quot;fine&quot;</p>') : new Response('', { status: 404 }))
  const repo = join(root, 'repo')
  mkdirSync(join(repo, 'src'), { recursive: true })
  writeFileSync(join(repo, 'src/add.mjs'), SOURCE)
  cpSync(join(here, '..', 'evidence.json'), join(repo, 'evidence.json'))
  mkdirSync(join(repo, 'docs/adr'), { recursive: true })
  for (const [file, text] of RULE) writeFileSync(join(repo, file), text)
  for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'first commit']]) assert.equal(spawnSync('git', args, { cwd: repo }).status, 0)
  cpSync(repo, join(root, 'scratch'), { recursive: true })
  return review({ lessons, isProtected: f => f.startsWith('factory/'), text: `\`\`\`json\n${JSON.stringify(answer)}\n\`\`\``, repo, scratch: join(root, 'scratch'), ticket: { number: 7, kind, title: 'x', body }, blob: 'https://h/blob/sha' })
}
const withItem = (answer, id, item) => ({ ...answer, items: { ...answer.items, [id]: item } })

test('a proven fix: the bug is reproduced and every quote is found', async t => {
  const md = await judge(t, 'fix', fix)
  assert.match(md, /已复现[^]*add\(1, 2\), 3[^]*2 !== 3/)
  assert.match(md, /\[src\/add\.mjs:1\]\(https:\/\/h\/blob\/sha\/src\/add\.mjs#L1\)/)
  assert.equal(md.match(/^- \[x\]/gm).length, 6)
})
test('a proven feature: web pages are compared as text, and an unproven claim stays unticked', async t => {
  const md = await judge(t, 'feature', feature)
  assert.equal(md.match(/^- \[x\]/gm).length, 5)
  assert.match(md, /- \[ \] \*\*是否改数据库\*\*：不改/)
})
test('the person approves the exact tasks that the Devs get', async t => {
  const r = await answerOf(t, 'fix', fix)
  assert.deepEqual(r.tasks, tasks)
  assert.match(r.markdown, /### 怎么做\n\n- 修正 add（`src\/add\.mjs`、`test\/new\.test\.mjs`）：use \+/)
})
test('every other kind has a shorter checklist, and is called out', async t => {
  const md = await judge(t, 'chore', { tasks, items: { impact: code, rules, lessons: past } })
  assert.match(md, /### 做什么\n\n\[chore\] x\n\n⚠[^]*- 1 \+ 2 = 3[^]*### 怎么做/)
  assert.doesNotMatch(await judge(t, 'fix', fix), /⚠/)
})
test('before the first failure, the history takes the place of the lessons', async t => {
  const first = withItem(fix, 'lessons', e('history', 'first commit'))
  assert.match(await judge(t, 'fix', first, ''), /提交历史/)
  await assert.rejects(judge(t, 'fix', first), /lessons: needs evidence from "lessons"/)
})
for (const [name, kind, answer, reason] of [
  ['a bug that does not reproduce', 'fix', { ...fix, repro: repro(2) }, /does not reproduce/],
  ['a reproduction that crashes', 'fix', { ...fix, repro: { ...repro(3), code: 'nonsense(' } }, /crashes instead/],
  ['a reproduction outside the tests', 'fix', { ...fix, repro: { ...repro(3), file: 'test/../src/x.test.mjs' } }, /must be a new test file/],
  ['a plan that touches the factory', 'fix', { ...fix, tasks: [{ ...tasks[0], files: ['factory/x.mjs'] }] }, /off limits/],
  ['no plan', 'feature', { items: feature.items }, /"tasks" must hold/],
  ['no reproduction', 'fix', { tasks, items: fix.items }, /repro: file and code are required/],
  ['an invented quote', 'fix', withItem(fix, 'cause', e('src/add.mjs', 'return a - b')), /cause: .*not in the source/],
  ['a file that does not exist', 'fix', withItem(fix, 'cause', e('src/no.mjs', 'return a - b')), /no such file/],
  ['a trivial quote', 'fix', withItem(fix, 'cause', e('src/add.mjs', '=>')), /at least 6 characters/],
  ['a claim without evidence', 'fix', withItem(fix, 'impact', { claim: 'safe', evidence: [] }), /impact: claim and evidence/],
  ['the wrong kind of evidence', 'fix', withItem(fix, 'cause', e('ticket', '收银员算错钱')), /cause: needs evidence from a file/],
  ['no look at past failures', 'fix', withItem(fix, 'lessons', code), /lessons: needs evidence from "lessons"/],
  ...RULE.map(([file], i) => [`a checklist that does not quote ${file}`, 'chore', { tasks, items: { impact: code, rules: quotes(RULE.toSpliced(i, 1)), lessons: past } }, /rules: needs evidence from/]),
  ['an invented principle', 'fix', withItem(fix, 'rules', quotes([['PRINCIPLES.md', 'move fast and break things'], ...RULE.slice(1)])), /rules: .*not in the source/],
  ['an invented failure', 'fix', withItem(fix, 'lessons', e('lessons', 'the disk was full')), /lessons: .*not in the source/],
  ['a dead link', 'feature', withItem(feature, 'practice', e('https://docs.example/gone', 'something')), /practice: .*HTTP 404/],
  ['a practice without a link', 'feature', withItem(feature, 'practice', code), /practice: needs evidence from an https page/],
  ['a value that the ticket does not name', 'feature', withItem(feature, 'value', e('ticket', '客户都很喜欢')), /value: .*not in the source/],
]) test(`rejects ${name}`, t => assert.rejects(judge(t, kind, answer), reason))

test('the prompt asks for a reproduction only for a fix', () => {
  const root = join(here, '..')
  assert.match(prompt(root, 'fix', ''), /"repro"/)
  assert.doesNotMatch(prompt(root, 'feature', ''), /"repro"/)
})
