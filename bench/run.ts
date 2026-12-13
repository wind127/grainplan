import { mkdirSync, writeFileSync } from 'node:fs'
import { cases } from './cases'
import { check, digest, evaluate } from './evaluate'
import { markdown, summarize } from './report'
import { baseline, solve } from '../src/solver'

const args = process.argv.slice(2)
if (process.env.npm_config_dev && !args.length) throw Error('请改用 npm run bench dev')
if (args[0] === 'case' && (args.length === 2 || (args.length === 3 && args[1] === 'confirm'))) {
  const id = args[args.length - 1]
  const sample = cases(!id.startsWith('Blind'), args.length === 3).find(s => s.id === id)
  if (!sample) throw Error(`没有此订单 ${id}`)
  const result = evaluate(sample)
  console.log(JSON.stringify({
    ...sample, result, baseline: baseline(sample.job), solution: solve(sample.job)
  }, null, 2))
  if (result.errors.length) process.exitCode = 1
} else {
  const mode = args[0] ?? 'full'
  if (args.length > 1 || (mode !== 'dev' && mode !== 'full' && mode !== 'confirm')) {
    throw Error('参数仅支持 dev、full、confirm 或 case [confirm] 订单编号')
  }
  const devOnly = mode === 'dev'
  const samples = cases(devOnly, mode === 'confirm')
  const rows = samples.map(evaluate)
  const errors = check(rows, devOnly)
  const report = summarize(rows, mode)
  const summary = markdown(report, rows, errors)
  // Ignore timing noise and machine metadata when comparing two runs.
  const fingerprint = digest(rows.map(r => [r.id, r.inputSha256, r.reference?.sha256, r.candidate?.sha256, r.optimum]))
  const dir = new URL('./results/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  writeFileSync(new URL(report.mode + '.json', dir), JSON.stringify({
    ...report, fingerprint, errors, rows
  }, null, 2) + '\n')
  writeFileSync(new URL(report.mode + '.md', dir), summary)
  console.log(summary)
  console.log('SHA-256', fingerprint)
  if (errors.length) process.exitCode = 1
}
