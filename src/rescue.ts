import { exactSheets } from './engine/exact'
import { prepare, type Axis } from './engine/geometry'
import { join, leaf, materialize, type Layout } from './engine/layout'
import type { Job, Plan } from './types'

interface Candidate {
  mask: number
  tree: Layout
  area: number
  penalty: number
  rank: number
}

// A local min-heap, using deterministic traversal order to break exact ties.
class Agenda {
  private data: Candidate[] = []

  push(value: Candidate) {
    let i = this.data.length
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.data[parent].rank <= value.rank) break
      this.data[i] = this.data[parent]
      i = parent
    }
    this.data[i] = value
  }

  pop(): Candidate | undefined {
    const first = this.data[0]
    const last = this.data.pop()
    if (this.data.length && last) {
      let i = 0
      while (i * 2 + 1 < this.data.length) {
        let child = i * 2 + 1
        if (child + 1 < this.data.length && this.data[child + 1].rank < this.data[child].rank) ++child
        if (last.rank <= this.data[child].rank) break
        this.data[i] = this.data[child]
        i = child
      }
      this.data[i] = last
    }
    return first
  }
}

const MAX_EXPANSIONS = 1600
const MAX_CREATED = 40000

/** Optional single-sheet search. A miss is never a certificate of infeasibility. */
export function rescue(job: Job): Plan | null {
  const batch = prepare(job)
  const { items, stock, kerf } = batch
  if (items.length > 18) return null
  if (items.length <= 8) {
    const plan = exactSheets(batch)
    return plan.sheets.length === 1 ? plan : null
  }

  // Inflating both axes by one kerf makes each binary join additive on its
  // split axis. Any subtree's unused inflated area must fit the global slack.
  const area = (w: number, h: number) => (w + kerf) * (h + kerf)
  const capacity = area(stock.w, stock.h)
  const slack = capacity - items.reduce((sum, item) => {
    const { w, h } = item.options[0]
    return sum + area(w, h)
  }, 0)
  if (slack < 0) return null
  // Copies of one line are interchangeable. Number them in tree traversal
  // order. Each subtree then contains an interval of each line's copy numbers.
  const runs: number[] = []
  let offset = 0
  for (const part of job.parts) {
    if (part.qty > 1) runs.push(((1 << part.qty) - 1) << offset)
    offset += part.qty
  }
  const full = (1 << items.length) - 1
  const queue = new Agenda()
  const expanded: Candidate[] = []
  const seen = new Set<number>()
  for (const [index, item] of items.entries()) {
    for (const piece of item.options) {
      queue.push({
        mask: 1 << index, tree: leaf(piece), area: area(piece.w, piece.h),
        penalty: 0, rank: -1,
      })
    }
  }

  function merge(a: Candidate, b: Candidate, axis: Axis): Plan | null {
    const vertical = axis === 'x'
    const x = a.tree, y = b.tree
    const w = vertical ? x.w + kerf + y.w : Math.max(x.w, y.w)
    const h = vertical ? Math.max(x.h, y.h) : x.h + kerf + y.h
    if (w > stock.w || h > stock.h) return null
    const needed = a.area + b.area
    const loss = area(w, h) - needed
    if (loss > slack) return null
    const mask = a.mask | b.mask
    if (mask === full) return materialize([join(x, y, axis, kerf)], batch)
    for (const run of runs) {
      const bits = run & mask
      if (bits & (bits + (bits & -bits))) return null
    }
    // Width/height <= 20,000. This mixed-radix key is exact for 18 bits.
    const key = (mask * 20001 + w) * 20001 + h
    if (seen.size >= MAX_CREATED || seen.has(key)) return null
    seen.add(key)
    // Prefer well-matched joins and low waste. A small bonus favors larger
    // groups when many interchangeable, equal-sized leaves tie.
    const gap = vertical ? Math.abs(x.h - y.h) / (h + kerf) : Math.abs(x.w - y.w) / (w + kerf)
    const penalty = Math.max(a.penalty, b.penalty, gap)
    const rank = penalty + loss / needed - 0.0001 * needed / capacity
    queue.push({ mask, tree: join(x, y, axis, kerf), area: needed, penalty, rank })
    return null
  }

  // Every pair of disjoint subsets is considered once when both are popped.
  while (expanded.length < MAX_EXPANSIONS) {
    const a = queue.pop()
    if (!a) break
    for (const b of expanded) {
      if (a.mask & b.mask) continue
      const plan = merge(a, b, 'x') ?? merge(a, b, 'y')
      if (plan) return plan
      if (seen.size >= MAX_CREATED) return null
    }
    expanded.push(a)
  }
  return null
}
