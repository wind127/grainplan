import { test } from 'node:test'
import assert from 'node:assert/strict'
import { samples } from '../src/samples'
import { audit } from '../src/audit'
import { solve, baseline } from '../src/solver'
import { afterCuts, area, summary, code, instruction } from '../src/metrics'
import { demonstrations } from '../src/witness'
import { parseJob, partsCSV, readCSV } from '../src/io'

test('每一步高亮的矩形都存在，回放终态与零件和余料逐块相同', () => {
  for (const job of [...samples, ...demonstrations.map((d) => d.job)]) {
    assert.deepEqual(parseJob(job), job)
    assert.deepEqual(readCSV(partsCSV(job.parts)), job.parts)
    for (const plan of [solve(job), baseline(job)]) {
      assert.deepEqual(audit(job, plan), [])
      let kerf = 0
      for (const sheet of plan.sheets) {
        const key = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => [x, y, w, h].join()
        for (const [i, c] of sheet.cuts.entries()) {
          const state = afterCuts(job, sheet.cuts, i)
          assert.ok(state.some((p) => key(p) === key(c)))
          const { distance } = instruction(c)
          const width = c.axis === 'x' ? c.w : c.h
          assert.ok(distance > 0 && distance < width)
          kerf += Math.min(width - distance, job.kerf) * (c.axis === 'x' ? c.h : c.w)
        }
        assert.deepEqual(
          afterCuts(job, sheet.cuts, sheet.cuts.length).map(key).sort(),
          [...sheet.pieces, ...sheet.waste].map(key).sort(),
        )
      }
      const m = summary(job, plan)
      assert.equal(m.loss, kerf)
      assert.equal(
        m.product,
        job.parts.reduce((t, p) => t + area(p) * p.qty, 0),
      )
      assert.ok(m.sheets >= m.lower)
      assert.equal(m.gross, m.product + m.leftover + m.trim + kerf)
    }
  }
})

test('60 个可见行号各不相同', () => {
  const labels = Array.from({ length: 60 }, (_, i) => code(i))
  assert.equal(new Set(labels).size, 60)
  assert.equal(labels[26], 'AA')
  assert.equal(labels[59], 'BH')
})
