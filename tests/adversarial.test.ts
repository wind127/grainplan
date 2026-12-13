import assert from 'node:assert/strict'
import test from 'node:test'
import { audit } from '../src/audit'
import { baseline, solve } from '../src/solver'
import type { Job, Part, Plan, Rect } from '../src/types'

import {nine,witness,sixteen,manual} from '../src/witness'
const part=(id:string,w:number,h:number,qty=1,rotate=false):Part=>({id,name:id,w,h,qty,rotate})

// Independent spatial check. Product, offcut and kerf interiors must tile the usable
// rectangle exactly once. Check vertical strips between all distinct X endpoints.
// Unlike replay, this check is deliberately independent of the order of cuts.
function tile(job: Job, plan: Plan) {
  for (const { cuts, pieces, waste } of plan.sheets) {
    const cells: Rect[] = [...pieces, ...waste]
    for (const c of cuts) {
      if (!job.kerf) continue
      if (c.axis === 'x') cells.push({ x: c.at, y: c.y, w: Math.min(job.kerf, c.x + c.w - c.at), h: c.h })
      else cells.push({ x: c.x, y: c.at, w: c.w, h: Math.min(job.kerf, c.y + c.h - c.at) })
    }
    const edges = Array.from(new Set(cells.flatMap(r => [r.x, r.x + r.w]))).sort((a, b) => a - b)
    assert.equal(edges[0], job.trim)
    assert.equal(edges.at(-1), job.w - job.trim)
    for (const x of edges.slice(0, -1)) {
      const column = cells.filter(r => r.x <= x && x < r.x + r.w).sort((a, b) => a.y - b.y)
      let y = job.trim
      for (const r of column) {
        assert.equal(r.y, y, '在 X=' + x + ' 处出现空隙或重叠')
        y += r.h
      }
      assert.equal(y, job.h - job.trim)
    }
  }
}

function verify(job: Job, plan: Plan) {
  assert.deepEqual(audit(job, plan), [])
  tile(job, plan)
}

test('九件错缝双列有单张见证，独立检查见证、基线和求解器的几何合法性', () => {
  verify(nine, witness)
  assert.equal(witness.sheets.length, 1)
  assert.equal(witness.sheets[0].cuts.length, 8)
  const reference = baseline(nine)
  const candidate = solve(nine)
  verify(nine, reference)
  verify(nine, candidate)
  console.log('错缝双列用板数', { witness: 1, baseline: reference.sheets.length, solve: candidate.sheets.length })
  assert.equal(candidate.sheets.length, 1)
  assert.equal(candidate.sheets[0].cuts.length, 8)
})

test('覆盖相同但执行顺序非法的方案须由逐刀回放拦截', () => {
  const broken = structuredClone(witness)
  const cuts = broken.sheets[0].cuts
  cuts.push(cuts.shift()!)
  tile(nine, broken)
  assert.ok(audit(nine, broken).length > 0)
})

test('无尾料的完整二叉切割，统一外扩一个锯缝可等价转为零锯缝', () => {
  const k = nine.kerf
  const expand = <T extends { w: number; h: number }>(r: T) => ({ ...r, w: r.w + k, h: r.h + k })
  const job = { ...expand(nine), parts: nine.parts.map(expand), kerf: 0 }
  const sheet = witness.sheets[0]
  const expanded = {
    cuts: sheet.cuts.map(c => ({ ...expand(c), at: c.at + k })),
    pieces: sheet.pieces.map(expand), waste: []
  }
  verify(job, { sheets: [expanded] })
  verify(job, solve(job))
  expanded.cuts.at(-1)!.at--
  assert.ok(audit(job, { sheets: [expanded] }).length > 0)
})

test('交换横纵、放大和等效修边保持小单最少板数，包含强制旋转与大于半板的锁向件', () => {
  // Merge H and I, including their separating kerf. The first seven cuts suffice.
  const eight = { ...nine, parts: [...nine.parts.slice(0, 7), part('HI', 597, 500)] }
  // Each pair of A pieces exceeds the usable extent along both axes.
  // B fits below A only after rotation. C fits beside A.
  const three: Job = {
    title: '三张下界', w: 1010, h: 800, trim: 5, kerf: 3,
    parts: [part('A', 501, 400, 3), part('B', 350, 850, 2, true), part('C', 120, 100)]
  }
  for (const [job, optimal] of [[eight, 1], [three, 3]] as const) {
    for (const swap of [false, true]) {
      for (const scale of [1, 3, 6]) {
        const pad = scale - 1
        const stretch = <T extends { w: number; h: number }>(r: T) => ({
          ...r, w: scale * (swap ? r.h : r.w), h: scale * (swap ? r.w : r.h)
        })
        const stock = stretch(job)
        const variant = {
          ...stock, w: stock.w + 2 * pad, h: stock.h + 2 * pad,
          kerf: job.kerf * scale, trim: job.trim * scale + pad,
          parts: job.parts.map(stretch).reverse()
        }
        const plan = solve(variant)
        verify(variant, plan)
        assert.equal(plan.sheets.length, optimal)
      }
    }
  }
})

test('十六件交错分割可用一张板，单独检查求解结果和手工见证', () => {
  const job=sixteen
  const candidate = solve(job)
  const reference = baseline(job)
  verify(job, manual)
  verify(job, candidate)
  verify(job, reference)
  console.log('交错四层用板数', { witness: 1, baseline: reference.sheets.length, solve: candidate.sheets.length })
  // The constructive witness gives the exact minimum, without requiring the solver to miss it.
  assert.equal(manual.sheets.length, 1)
  assert.equal(manual.sheets[0].cuts.length, 15)
  assert.ok(candidate.sheets.length <= reference.sheets.length)
})
