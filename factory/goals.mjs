// Computes the numbers defined in GOALS.md from the commit history and the factory's own issue comments. Nothing is stored.
// Usage: node factory/goals.mjs   prints Markdown
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** log: commit messages. comments: [{ issue, body }] written by the factory. */
export function measure(log, comments) {
  const landed = [...log.matchAll(/^Kind: (\S+)\nIssue: #(\d+)$/gm)].map(([, kind, issue]) => ({ kind, issue: Number(issue) }))
  const stops = comments.filter(c => c.body.startsWith('Stopped'))
  const approvals = comments.filter(c => c.body.startsWith('## 开工前清单'))
  const count = kind => landed.filter(t => t.kind === kind).length
  const clean = landed.filter(t => !stops.some(c => c.issue === t.issue)).length
  return {
    G1: [clean, landed.length],
    G2: [approvals.length + stops.length, landed.length],
    G3: [count('fix'), count('feature')],
  }
}

export const titles = text => Object.fromEntries([...text.matchAll(/^## (G\d+) (.+)$/gm)].map(m => [m[1], m[2]]))

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const run = (cmd, ...args) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28 })
    if (r.status !== 0) throw new Error(r.stderr)
    return r.stdout
  }
  const lines = run('gh', 'api', '--paginate', `repos/${process.env.GITHUB_REPOSITORY}/issues/comments?per_page=100`,
    '--jq', '.[] | select(.user.login == "github-actions[bot]") | {issue: (.issue_url | split("/") | last | tonumber), body} | tojson')
  const values = measure(run('git', 'log', '--format=%B'), lines.split('\n').filter(Boolean).map(l => JSON.parse(l)))
  console.log('## 项目目标\n\n| 目标 | 现在 | 算法 |\n|---|---|---|')
  for (const [id, title] of Object.entries(titles(readFileSync('GOALS.md', 'utf8')))) {
    const [a, b] = values[id]
    console.log(`| ${id} ${title} | ${b ? (a / b).toFixed(2) : '无数据'} | ${a} / ${b} |`)
  }
}
