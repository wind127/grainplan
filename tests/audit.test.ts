import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cases, sizes, type Group } from '../bench/cases'
import { check, type Row } from '../bench/evaluate'
import { minimumSheets } from '../bench/oracle'
import { audit } from '../src/audit'
import type { Job, Plan, Sheet } from '../src/types'

const job: Job = {
  title: '手工样例', w: 15, h: 13, trim: 2, kerf: 2,
  parts: [
    { id: 'A', name: '抽面', w: 4, h: 3, qty: 1, rotate: false },
    { id: 'B', name: '背板', w: 8, h: 5, qty: 1, rotate: true }
  ]
}
const plan: Plan = {
  sheets: [{
    pieces: [
      { id: 'A', copy: 1, x: 2, y: 2, w: 4, h: 3, rotated: false },
      { id: 'B', copy: 1, x: 8, y: 2, w: 5, h: 8, rotated: true }
    ],
    cuts: [
      { x: 2, y: 2, w: 11, h: 9, axis: 'x', at: 6 },
      { x: 2, y: 2, w: 4, h: 9, axis: 'y', at: 5 },
      { x: 8, y: 2, w: 5, h: 9, axis: 'y', at: 10 }
    ],
    waste: [{ x: 2, y: 7, w: 4, h: 4 }]
  }]
}

test('独立回放支持锁向、旋转、修边及不足一个锯缝的尾端', () => {
  assert.deepEqual(audit(job, plan), [])
  const second = structuredClone(plan.sheets[0])
  ;[second.cuts[1], second.cuts[2]] = [second.cuts[2], second.cuts[1]]
  second.pieces.forEach(p => p.copy = 2)
  const two = { ...job, parts: job.parts.map(p => ({ ...p, qty: 2 })) }
  assert.deepEqual(audit(two, { sheets: [plan.sheets[0], second] }), [])
  second.pieces[0].copy = 1
  assert.ok(audit(two, { sheets: [plan.sheets[0], second] }).length)
})

const damage: Record<string, (s: Sheet, j: Job) => void> = {
  '切错顺序': s => { s.cuts.reverse() },
  '多切一刀': s => { s.cuts.push(s.cuts[0]) },
  '漏切尾料': s => { s.cuts.pop() },
  '切在边界': s => { s.cuts[0].at = 2 },
  '切位越界': s => { s.cuts[1].at = 12 },
  '非整数切位': s => { s.cuts[1].at = 4.5 },
  '无效方向': s => { s.cuts[1].axis = 'z' as 'x' },
  '从半块板下刀': s => { s.cuts[0].w-- },
  '余料丢失': s => { s.waste.length = 0 },
  '余料重复': s => { s.waste.push(s.waste[0]) },
  '余料越界': s => { s.waste[0].x = -1 },
  '余料与成品重叠': s => { s.waste[0] = s.pieces[0] },
  '缺失成品': s => { s.waste.push(s.pieces.pop()!) },
  '成品编号不存在': s => { s.pieces[0].id = 'C' },
  '副本编号越界': s => { s.pieces[0].copy = 0 },
  '成品错位': s => { s.pieces[0].x++ },
  '忽视锁向': (_, j) => { j.parts[1].rotate = false },
  '同面积错规格': (_, j) => { j.parts[0].w = 3; j.parts[0].h = 4 },
  '漏报旋转': s => { s.pieces[1].rotated = false },
  '锯缝偏差': (_, j) => { j.kerf = 0 },
  '修边偏差': (_, j) => { j.trim++ },
  '无效数值': s => { s.pieces[0].w = NaN },
  '非法清单': (_, j) => { j.parts[1].id = 'A' },
  '空板': s => { s.pieces.length = 0 }
}
for (const [name, change] of Object.entries(damage)) {
  test(`故障注入 · ${name}`, () => {
    const input = structuredClone(job)
    const output = structuredClone(plan)
    change(output.sheets[0], input)
    assert.ok(audit(input, output).length, `漏检 ${name}`)
  })
}

test('独立穷举能区分面积下界与贯通切割可行性', () => {
  // A 3×3 pinwheel tiles perfectly, but no first through-cut exists.
  const wheel: Job = {
    title: '风车', w: 3, h: 3, trim: 0, kerf: 0,
    parts: [
      { id: '1', name: '正方', w: 1, h: 1, qty: 1, rotate: false },
      { id: '2', name: '竖向', w: 1, h: 2, qty: 2, rotate: false },
      { id: '3', name: '横向', w: 2, h: 1, qty: 2, rotate: false }
    ]
  }
  assert.equal(minimumSheets(wheel), 2)
  wheel.parts[1].rotate = true
  assert.equal(minimumSheets(wheel), 1)
  wheel.kerf = 1
  // Each pair consumes a whole sheet now, leaving the center for a third.
  assert.equal(minimumSheets(wheel), 3)
})

test('独立穷举在转置、顺序反转及等效修边下保持最优板数', () => {
  for (const { id, job: input } of cases(true).filter(c => c.group === 'Tiny')) {
    const expected = minimumSheets(input)
    const mirror = {
      ...input, w: input.h + 2, h: input.w + 2, trim: input.trim + 1,
      parts: [...input.parts].reverse().map(p => ({ ...p, w: p.h, h: p.w }))
    }
    assert.equal(minimumSheets(mirror), expected, id)
  }
})

test('验收门槛拒绝样本缺失、故障、留出集平局及微型命中率不足', () => {
  // Synthetic scores only. Never instantiate the held-out orders in unit tests.
  const mock = { sheets: 2, cuts: 2, ms: 1, sha256: '' }
  const rows: Row[] = (Object.keys(sizes) as Group[]).flatMap(group =>
    Array.from({ length: sizes[group] }, (_, i): Row => ({
      id: group + i, group, kind: '', inputSha256: '', boardArea: 12, productArea: 8, parts: 2,
      reference: { ...mock }, candidate: { ...mock }, optimum: group.endsWith('Tiny') ? 2 : null,
      errors: []
    })))
  assert.ok(check(rows, false).some(s => s.includes('留出')))
  rows.find(r => r.group === 'Blind')!.candidate!.sheets = 1
  assert.deepEqual(check(rows, false), [])
  assert.ok(check(rows.slice(1), false).length)
  rows[0].errors.push('回放失败')
  assert.ok(check(rows, false).length)
  rows[0].errors = []
  const micro = rows.filter(r => r.optimum !== null)
  for (const row of micro.slice(0, 3)) row.optimum = 1
  assert.deepEqual(check(rows, false), []) // 177 / 180
  micro[3].optimum = 1
  assert.ok(check(rows, false).some(s => s.includes('98%'))) // 176 / 180
})
