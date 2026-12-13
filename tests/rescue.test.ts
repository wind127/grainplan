import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import type { Job } from '../src/types'
import { sixteen } from '../src/witness'
import { solve } from '../src/solver'
import { audit } from '../src/audit'
import { rescue } from '../src/rescue'

function generate(): Job[] {
  let state = 0xc573fa62
  function random() {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 0x100000000
  }
  function int(n: number) { return Math.floor(random() * n) }
  return Array.from({ length: 120 }, (_, index) => {
    const count = 9 + index % 10
    const slack = [0, 0.015, 0.06][Math.floor(index / 40)]
    const trim = int(11), kerf = int(7)
    const w = 1900 + int(900), h = 960 + int(600)
    const pieces = [{ w: w - 2 * trim + kerf, h: h - 2 * trim + kerf }]
    while (pieces.length < count) {
      pieces.sort((a, b) => b.w * b.h - a.w * a.h)
      const box = pieces.shift()!
      const axis = random() < box.w / (box.w + box.h) ? 'w' : 'h'
      const split = Math.floor(box[axis] * (0.28 + random() * 0.44))
      pieces.push({ ...box, [axis]: split }, { ...box, [axis]: box[axis] - split })
    }
    for (let i = count - 1; i > 0; i--) {
      const j = int(i + 1)
      const temp = pieces[i]
      pieces[i] = pieces[j]
      pieces[j] = temp
    }
    const parts = pieces.map((box, i) => {
      const rotate = random() < 0.35
      const swap = rotate && random() < 0.5
      const shrink = (n: number) => n - kerf - Math.floor((n - kerf) * slack * random())
      const w = shrink(swap ? box.h : box.w)
      const h = shrink(swap ? box.w : box.h)
      return { id: String(i), name: '件' + i, qty: 1, rotate, w, h }
    })
    return { title: '可行单板 ' + index, w, h, kerf, trim, parts }
  })
}

test('独立构造 120 份有单板解的订单，统计补搜与默认策略的命中率', () => {
  const jobs = generate()
  const sha256 = createHash('sha256').update(JSON.stringify(jobs)).digest('hex')
  assert.equal(sha256, 'a964ca94cdbe0966b9a73f92a4d9d7bdcc20b36d8c5c0d5383f83c35dcf62a9e')
  const misses: number[] = []
  const groups = [0, 1, 2].map(() => ({ hits: 0, missedByDefault: 0, recovered: 0 }))
  const times: number[] = []
  for (const [i, job] of jobs.entries()) {
    const group = groups[Math.floor(i / 40)]
    const before = structuredClone(job)
    const missed = solve(job).sheets.length !== 1
    const start = performance.now()
    const result = rescue(job)
    times.push(performance.now() - start)
    assert.deepEqual(result, rescue(job))
    assert.deepEqual(job, before)
    if (missed) group.missedByDefault++
    if (result) {
      assert.equal(result.sheets.length, 1)
      assert.deepEqual(audit(job, result), [], job.title)
      group.hits++
      if (missed) group.recovered++
    } else misses.push(i)
  }
  times.sort((a, b) => a - b)
  console.log({
    sha256, misses,
    groups, p95Ms: times[113], maxMs: times[119],
  })
  assert.ok(groups[0].hits >= 38)
  assert.ok(groups.reduce((sum, g) => sum + g.hits, 0) >= 72)
})

test('十六件交错订单及转置逆序订单均可排入一张板', () => {
  for (const job of [sixteen, {
    ...sixteen, w: sixteen.h, h: sixteen.w,
    parts: [...sixteen.parts].reverse().map(p => ({ ...p, w: p.h, h: p.w })),
  }]) {
    const plan = rescue(job)
    assert.ok(plan)
    assert.equal(plan.sheets.length, 1)
    assert.equal(plan.sheets[0].cuts.length, 15)
    assert.equal(plan.sheets[0].waste.length, 0)
    assert.deepEqual(audit(job, plan), [])
  }
})

test('同规格 18 件可互换副本，数量超限和膨胀面积超限返回空结果', () => {
  const job: Job = {
    title: '十八件', w: 180, h: 100, trim: 0, kerf: 0,
    parts: [{ id: 'A', name: '面板', w: 20, h: 50, qty: 18, rotate: true }],
  }
  const plan = rescue(job)
  assert.ok(plan)
  assert.deepEqual(audit(job, plan), [])
  assert.equal(rescue({ ...job, kerf: 1 }), null)
  assert.equal(rescue({ ...job, parts: [{ ...job.parts[0], qty: 19 }], w: 220 }), null)
  assert.throws(() => rescue({ ...job, trim: -1 }))
})

test('面积够大也可能排不下两件锁向件，小单与补搜均保留未命中状态', () => {
  const job: Job = {
    title: '半边冲突', w: 10, h: 10, trim: 0, kerf: 0,
    parts: [
      { id: 'A', name: '面板', w: 6, h: 6, qty: 2, rotate: false },
      { id: 'B', name: '垫片', w: 1, h: 1, qty: 7, rotate: false },
    ],
  }
  assert.equal(rescue(job), null)
  assert.equal(rescue({ ...job, parts: [job.parts[0]] }), null)
})
