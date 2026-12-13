import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { audit } from '../src/audit'
import { solve } from '../src/solver'
import type { Job, Part, Plan, Sheet } from '../src/types'
import { cases } from './cases'

type Item = Part & { copy: number }
type Score = (p: Part) => number
const orders: Score[] = [p => p.w * p.h, p => Math.max(p.w, p.h), p => p.w, p => p.h]
type Hit = { sheet: Sheet; slot: number; turned: boolean; w: number; h: number; score: number }
const cutCount = (plan: Plan) => plan.sheets.reduce((sum, s) => sum + s.cuts.length, 0)
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

// Greedy guillotine reference. No geometry helpers or scores from the main engine.
function pack(job: Job, items: Item[], areaFirst: boolean, verticalFirst: boolean): Plan {
  const sheets: Sheet[] = []
  for (const item of items) {
    let hit: Hit | undefined
    const scan = (sheet: Sheet) => {
      for (const [slot, rect] of sheet.waste.entries()) {
        for (const turned of item.rotate && item.w !== item.h ? [false, true] : [false]) {
          const w = turned ? item.h : item.w
          const h = turned ? item.w : item.h
          const dx = rect.w - w, dy = rect.h - h
          if (dx < 0 || dy < 0) continue
          // One unit of the primary criterion outweighs every possible secondary difference.
          const score = areaFirst
            ? (rect.w * rect.h - w * h) * 20001 + Math.min(dx, dy)
            : Math.min(dx, dy) * 20001 + Math.max(dx, dy)
          if (!hit || score < hit.score) hit = { sheet, slot, turned, w, h, score }
        }
      }
    }
    for (const sheet of sheets) scan(sheet)
    if (!hit) {
      const { trim, w, h } = job
      const fresh: Sheet = { pieces: [], cuts: [], waste: [{ x: trim, y: trim, w: w - trim * 2, h: h - trim * 2 }] }
      sheets.push(fresh)
      scan(fresh)
    }
    if (!hit) throw Error('无法放置 ' + item.id)
    const { sheet, slot, turned, w, h }: Hit = hit
    const [block] = sheet.waste.splice(slot, 1)
    let remaining = block
    for (const axis of verticalFirst ? ['x', 'y'] as const : ['y', 'x'] as const) {
      const side = axis === 'x' ? 'w' : 'h'
      const size = axis === 'x' ? w : h
      if (remaining[side] === size) continue
      const at = remaining[axis] + size
      sheet.cuts.push({ ...remaining, axis, at })
      const tail = remaining[side] - size - job.kerf
      if (tail > 0) sheet.waste.push({ ...remaining, [axis]: at + job.kerf, [side]: tail })
      remaining = { ...remaining, [side]: size }
    }
    sheet.pieces.push({ ...remaining, id: item.id, copy: item.copy, rotated: turned })
  }
  return { sheets }
}

function challenge(job: Job): Plan {
  const items = job.parts.flatMap(p => Array.from({ length: p.qty }, (_, i) => ({ ...p, copy: i + 1 })))
  let best: Plan | undefined
  for (const metric of orders) {
    const sorted = [...items].sort((a,b) => metric(b) - metric(a))
    for (const areaFirst of [false, true]) {
      for (const verticalFirst of [false, true]) {
        const trial = pack(job, sorted, areaFirst, verticalFirst)
        assert.deepEqual(audit(job, trial), [], job.title)
        if (!best || trial.sheets.length < best.sheets.length ||
            (trial.sheets.length === best.sheets.length && cutCount(trial) < cutCount(best))) best = trial
      }
    }
  }
  return best!
}

type Saved = { id: string; inputSha256: string; candidate: { sha256: string } }
const confirm = JSON.parse(readFileSync(new URL('./results/confirm.json', import.meta.url), 'utf8'))
const archive = new Map<string, Saved>(confirm.rows.map((r: Saved) => [r.id, r]))
const rows = cases(false, true).filter(c => c.group === 'Dev' || c.group === 'Blind').map(({ group, id, kind, job }) => {
  const frozen = archive.get(id)
  assert.equal(hash(job), frozen?.inputSha256, id + ' 输入不符')
  const ref = challenge(job)
  const app = solve(structuredClone(job))
  assert.deepEqual(audit(job, app), [], id)
  assert.equal(hash(app), frozen?.candidate.sha256, id + ' 与确认时的方案不同')
  return {
    group, id, kind, ref: ref.sheets.length, app: app.sheets.length,
    refCuts: cutCount(ref), appCuts: cutCount(app), refHash: hash(ref)
  }
})
assert.equal(rows.length, 400)
assert.equal(rows.filter(r => r.group === 'Blind').length, 160)

type Row = typeof rows[number]
function aggregate(label: string, items: Row[]) {
  const sum = (k: 'ref'|'app'|'refCuts'|'appCuts') => items.reduce((n,r) => n + r[k], 0)
  const win = items.filter(r => r.app < r.ref).length
  const loss = items.filter(r => r.app > r.ref).length
  const rate = ((1 - sum('app') / sum('ref')) * 100).toFixed(2)
  return `| ${label} | ${items.length} | ${sum('ref')} → ${sum('app')} | ${rate}% | ${win} / ${items.length - win - loss} / ${loss} | ${sum('refCuts')} → ${sum('appCuts')} |`
}
const loss = rows.filter(r => r.app > r.ref)
const tied = rows.filter(r => r.app === r.ref)
const moreCuts = tied.filter(r => r.appCuts > r.refCuts)
const fewerCuts = tied.filter(r => r.appCuts < r.refCuts)
const losing = [...loss, ...moreCuts]
const md = [
  '# 追加对照 · 16 种贯通切割策略',
  '',
  '在原评测结束后新增一条更强的参考线，用来检验简单首适配对收益幅度的影响。使用[独立确认组](../bench/results/confirm.md)的全部 400 份常规订单。沿用原有编号，Dev 与 Blind 在本轮都只用于比较。这是事后追加的同样本复核，原有验收门槛保持不变。',
  '',
  '## 多策略基线 → 寸木智能排版',
  '',
  '胜、平、负只按寸木用板张数更少、相同、更多计数。节板率以多策略基线总用板数为分母。',
  '',
  '| 范围 | 单量 | 原板张数 | 节板率 | 胜 / 平 / 负 | 总刀数 |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',
  aggregate('合计', rows),
  ...['Dev', 'Blind'].map(g => aggregate(g, rows.filter(r => r.group === g))),
  ...[...new Set(rows.map(r => r.kind))].map(k => aggregate(k, rows.filter(r => r.kind === k))),
  '',
  '前两组按样本编号分组，后五组按订单类型重新拆分，不能叠加。' +
    `同板数的 ${tied.length} 单中，寸木少切 ${fewerCuts.length} 单，刀数相同 ${tied.length - fewerCuts.length - moreCuts.length} 单，多切 ${moreCuts.length} 单。`,
  '',
  '## 失利订单',
  '',
  `寸木多用板 ${loss.length} 单，同板数多切 ${moreCuts.length} 单。下表列出按先少用板、再少切的顺序比较时全部失利编号。`,
  '',
  ...(losing.length ? [
    '| 编号 | 类型 | 原板张数 | 刀数 |',
    '| --- | --- | ---: | ---: |',
    ...losing.map(r => `| ${r.id} | ${r.kind} | ${r.ref} → ${r.app} | ${r.refCuts} → ${r.appCuts} |`)
  ] : ['本轮没有失利订单。']),
  '',
  '## 方法与复现',
  '',
  '1. 展开每件零件，分别按面积、最长边、原始宽、原始高降序排列，分数相同保留输入顺序。',
  '2. 对每件零件，扫描所有已开原板中的自由矩形及允许的旋转方向。策略一先最小化两侧剩余长度中的较小值，再最小化较大值。策略二先最小化矩形与零件的面积差，再最小化较小余边。并列时按开板顺序、余料产生顺序、原方向优先。无处可放才开新板。',
  '3. 零件靠左上角，分别尝试全程先横切、全程先竖切。切后余料按产生顺序保留，不跨块合并。4 × 2 × 2 共 16 次独立排样，逐单选板数最少、其次刀数最少的方案。参考算法未调用寸木求解器的内部排版函数。',
  '4. 全部 6,400 个参考方案与 400 个寸木方案通过同一独立逐刀审计。订单与寸木方案的 SHA-256 均与冻结确认记录相符。固定上述规则后一次性比较，未据结果调参。',
  '',
  '在项目根目录运行 `npx --no-install tsx bench/challenger.ts` 可重新计算本页，任一回放或原始摘要核对失败都会中止。运行 `npm run bench case confirm Dev-001` 可查看指定订单及原始评测方案，其中 baseline 仍指首适配。',
  '',
  '上述差异仅对应合成订单和这里的两种实现。没有约束相等的计算时间，也没有与商业软件或真实车间对照。大单未证明全局最优。',
  '',
  `本轮逐单对照的 SHA-256 为 \`${hash(rows)}\`。`,
  ''
].join('\n')
writeFileSync(new URL('../docs/challenger.md', import.meta.url), md)
console.log(md)
