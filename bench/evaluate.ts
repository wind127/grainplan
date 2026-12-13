import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { audit } from '../src/audit'
import { baseline, solve } from '../src/solver'
import type { Job, Plan } from '../src/types'
import { sizes, type Case, type Group } from './cases'
import { minimumSheets } from './oracle'

export const digest = (obj: unknown) => createHash('sha256').update(JSON.stringify(obj)).digest('hex')
const message = (error: unknown) => error instanceof Error ? error.message : String(error)

export type Run = {
  sheets: number
  cuts: number
  ms: number
  sha256: string
}
export type Row = Omit<Case, 'job'> & {
  inputSha256: string
  boardArea: number
  productArea: number
  parts: number
  reference: Run | null
  candidate: Run | null
  optimum: number | null
  errors: string[]
}

function measure(job: Job, engine: (input: Job) => Plan, name: string, errors: string[]): Run | null {
  try {
    const first = structuredClone(job)
    const start = performance.now()
    const plan = engine(first)
    const ms = performance.now() - start
    const faults = audit(job, plan)
    const snapshot = structuredClone(plan)
    const second = structuredClone(job)
    const repeated = engine(second)
    if (!isDeepStrictEqual(snapshot, repeated)) errors.push(`${name}重复调用结果不同`)
    if (!isDeepStrictEqual(first, job) || !isDeepStrictEqual(second, job)) errors.push(`${name}改写了输入`)
    if (faults.length) {
      errors.push(`${name}回放失败，${faults.slice(0, 3).join('，')}`)
      return null
    }
    return {
      sheets: snapshot.sheets.length,
      cuts: snapshot.sheets.reduce((n, sheet) => n + sheet.cuts.length, 0),
      ms: +ms.toFixed(4),
      sha256: digest(snapshot)
    }
  } catch (error) {
    errors.push(`${name}异常，${message(error)}`)
    return null
  }
}

export function evaluate({ id, group, kind, job }: Case): Row {
  const errors: string[] = []
  const reference = measure(job, baseline, '基线', errors)
  const candidate = measure(job, solve, '优化器', errors)
  let optimum = null
  if (group.endsWith('Tiny')) {
    try {
      optimum = minimumSheets(job)
      if ((candidate && candidate.sheets < optimum) || (reference && reference.sheets < optimum)) {
        errors.push('低于独立穷举最优值')
      }
    } catch (error) {
      errors.push(`穷举失败，${message(error)}`)
    }
  }
  if (reference && candidate) {
    if (candidate.sheets > reference.sheets) errors.push('用板增加')
    if (candidate.sheets === reference.sheets && candidate.cuts > reference.cuts) errors.push('等板数下刀数增加')
  }
  return {
    id, group, kind, inputSha256: digest(job), boardArea: job.w * job.h,
    productArea: job.parts.reduce((n, p) => n + p.qty * p.w * p.h, 0),
    parts: job.parts.reduce((n, p) => n + p.qty, 0),
    reference, candidate, optimum, errors
  }
}

export type Pair = Row & { reference: Run; candidate: Run }
export const validPairs = (rows: Row[]): Pair[] =>
  rows.filter((r): r is Pair => Boolean(r.reference && r.candidate))

export function check(rows: Row[], devOnly: boolean) {
  const errors: string[] = []
  for (const group of Object.keys(sizes) as Group[]) {
    const expected = devOnly && group.startsWith('Blind') ? 0 : sizes[group]
    if (rows.filter(r => r.group === group).length !== expected) errors.push(`${group} 样本数不符`)
  }
  if (new Set(rows.map(r => r.id)).size !== rows.length) errors.push('存在重复编号')
  const failures = rows.filter(r => r.errors.length).length
  if (failures) errors.push(`${failures} 单出现异常，详见各单记录`)
  const optimumCount = devOnly ? sizes.Tiny : sizes.Tiny + sizes.BlindTiny
  const hits = rows.filter(r => r.optimum !== null && r.candidate?.sheets === r.optimum).length
  if (hits * 100 < 98 * optimumCount) errors.push('微型穷举命中率低于 98%')
  const blind = validPairs(rows).filter(r => r.group === 'Blind')
  const saved = blind.reduce((total, r) => total + r.reference.sheets - r.candidate.sheets, 0)
  if (!devOnly && (blind.length !== sizes.Blind || saved <= 0)) errors.push('常规留出集合计用板未严格改善或数据不足')
  return errors
}
