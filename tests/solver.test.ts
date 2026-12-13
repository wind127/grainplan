import { test } from 'node:test'
import assert from 'node:assert/strict'
import { minimumSheets } from '../bench/oracle'
import { audit } from '../src/audit'
import { baseline, solve } from '../src/solver'
import type { Job, Sheet } from '../src/types'

function order(sizes: [number, number][], qty = 1): Job {
  return {
    title: '排版验证', w: 10, h: 10, trim: 0, kerf: 1,
    parts: sizes.map(([w, h], i) => ({ id: String(i), name: '边条', w, h, qty, rotate: false }))
  }
}

test('切割树合并整条余料，保留一张板并省下一刀', () => {
  const job = order([[4, 4]], 4)
  const plan = solve(job)
  assert.equal(baseline(job).sheets[0].cuts.length, 6)
  assert.equal(plan.sheets.length, 1)
  assert.equal(plan.sheets[0].cuts.length, 5)
  assert.deepEqual(audit(job, plan), [])
})

test('微型动态规划能把六件锁向零件排入同一张板', () => {
  const job = order([[8, 1], [1, 4], [3, 3], [2, 2], [2, 4], [6, 4]])
  const plan = solve(job)
  assert.equal(baseline(job).sheets.length, 2)
  assert.equal(plan.sheets.length, 1)
  assert.deepEqual(audit(job, plan), [])
})

test('跨板组合允许重复图案，正确区分同尺寸订单行与独立副本', () => {
  const job = order([[2, 5], [2, 5], [6, 2], [5, 6], [4, 7]], 3)
  const before = structuredClone(job)
  const plan = solve(job)
  assert.equal(baseline(job).sheets.length, 6)
  assert.equal(plan.sheets.length, 5)
  const area = (sheet: Sheet) => sheet.pieces.reduce((sum, p) => sum + p.w * p.h, 0)
  const areas = plan.sheets.map(area)
  assert.deepEqual(areas, [...areas].sort((a, b) => b - a))
  assert.deepEqual(audit(job, plan), [])
  assert.deepEqual(solve(job), plan)
  assert.deepEqual(job, before)
  assert.equal(new Set(plan.sheets.flatMap(s => s.cuts)).size, plan.sheets.flatMap(s => s.cuts).length)
})

test('仅允许旋转时才交换长宽，末端不足一个锯缝也要切下', () => {
  const job = order([[5, 10]])
  job.h = 6
  job.kerf = 3
  assert.throws(() => solve(job), /放不进/)
  job.parts[0].rotate = true
  const plan = solve(job)
  const [sheet] = plan.sheets
  assert.equal(sheet.pieces[0].rotated, true)
  assert.equal(sheet.cuts.length, 1)
  assert.equal(sheet.waste.length, 0)
  assert.deepEqual(audit(job, plan), [])
})

test('两个入口均拒绝整单非法输入，不截断清单或静默丢件', () => {
  const valid = order([[1, 1]])
  const bad = [
    { ...valid, parts: [] },
    { ...valid, kerf: NaN },
    { ...valid, trim: 5 },
    { ...valid, h: 4.5 },
    { ...valid, parts: [...valid.parts, ...valid.parts] },
    order([[1, 1], [1, 2]], 151),
    order([[2, 3], [11, 1]]),
    order([[0, 3]]),
  ]
  for (const job of bad) {
    assert.throws(() => solve(job))
    assert.throws(() => baseline(job))
  }
})

test('穷举 3×2 原板的三件锁向多重集，含零锯缝和有锯缝两类', () => {
  const all: [number, number][] = [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1], [3, 2]]
  let checks = 0
  for (let i = 0; i < all.length; ++i) {
    for (let j = i; j < all.length; ++j) {
      for (let k = j; k < all.length; ++k) {
        for (const kerf of [0, 1]) {
          const job = { ...order([all[i], all[j], all[k]]), w: 3, h: 2, kerf }
          const plan = solve(job)
          assert.equal(plan.sheets.length, minimumSheets(job))
          assert.deepEqual(audit(job, plan), [])
          ++checks
        }
      }
    }
  }
  assert.equal(checks, 112)
})

test('最大规格 60 行 300 件，组合状态超过安全整数时仍正确', () => {
  const stress = process.env.GRAINPLAN_STRESS === '1'
  const elapsed: number[] = []
  let seed = 697839
  function random(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return 1 + Math.floor(seed / 0x100000000 * n)
  }
  for (let i = 0; i < (stress ? 48 : 6); ++i) {
    const sizes = Array.from({ length: 60 }, (_, line): [number, number] => {
      const choices: [number, number][] = [
        [1, 1], [19600, 19600], [random(8000), random(10000)],
        [random(19600), random(19600)], [random(2000), random(80)],
        [1 + line * 300, 19600 - line * 300],
      ]
      return choices[i % choices.length]
    })
    const job = order(sizes, 5)
    job.w = job.h = 20000
    job.trim = 200
    job.kerf = 20
    for (const p of job.parts) p.rotate = true
    const start = performance.now()
    const plan = solve(job)
    elapsed.push(performance.now() - start)
    assert.deepEqual(audit(job, plan), [])
    assert.equal(plan.sheets.flatMap(s => s.pieces).length, 300)
  }
  if (stress) {
    elapsed.sort((a, b) => a - b)
    console.log({
      runs: elapsed.length,
      medianMs: (elapsed[23] + elapsed[24]) / 2,
      p95Ms: elapsed[45],
      maxMs: elapsed[47],
      maxRSSMiB: process.resourceUsage().maxRSS / 1024,
    })
  }
})
