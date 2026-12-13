import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import type { Job } from '../src/types'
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
    }
  }
  times.sort((a, b) => a - b)
  console.log({
    sha256: createHash('sha256').update(JSON.stringify(jobs)).digest('hex'),
    groups, p95Ms: times[113], maxMs: times[119],
  })
  assert.ok(groups[0].hits >= 38)
  assert.ok(groups.reduce((sum, g) => sum + g.hits, 0) >= 72)
})
