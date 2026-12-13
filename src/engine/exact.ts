import type { Plan } from '../types'
import type { Batch } from './geometry'
import { join, leaf, materialize, type Layout } from './layout'

// Keep only non-dominated dimensions. A smaller envelope can always replace a
// larger one in a slicing tree because sum and max are monotone in both inputs.
function frontier(candidates: Layout[]): Layout[] {
  candidates.sort((a, b) => a.w - b.w || a.h - b.h || a.cuts - b.cuts)
  const result: Layout[] = []
  let height = Infinity
  for (const candidate of candidates) {
    if (candidate.h < height) {
      result.push(candidate)
      height = candidate.h
    }
  }
  return result
}

export function exactSheets(batch: Batch): Plan {
  const { items, kerf, stock } = batch
  const full = (1 << items.length) - 1
  const states: Layout[][] = [[]]
  const sheets = new Uint8Array(full + 1)
  const cuts = new Uint8Array(full + 1)
  const pick: Layout[] = []
  const rest = new Uint16Array(full + 1)
  for (let mask = 1; mask <= full; ++mask) {
    if ((mask & (mask - 1)) === 0) {
      states[mask] = items[Math.log2(mask)].options.map(leaf)
    } else {
      const candidates: Layout[] = []
      // Only the side containing the highest set bit is considered first.
      for (let left = (mask - 1) & mask; left > (mask ^ left); left = (left - 1) & mask) {
        const right = mask ^ left
        for (const a of states[left]) {
          for (const b of states[right]) {
            if (a.w + kerf + b.w <= stock.w) candidates.push(join(a, b, 'x', kerf))
            if (a.h + kerf + b.h <= stock.h) candidates.push(join(a, b, 'y', kerf))
          }
        }
      }
      states[mask] = frontier(candidates)
    }

    // Minimize sheet count over all partitions into feasible subsets. Cuts
    // break ties inside the retained frontiers, without a global cut guarantee.
    if (states[mask].length) {
      sheets[mask] = 1
      cuts[mask] = 255
      for (const node of states[mask]) {
        const cost = node.cuts + Number(node.w < stock.w) + Number(node.h < stock.h)
        if (cost < cuts[mask]) {
          cuts[mask] = cost
          pick[mask] = node
        }
      }
    } else {
      sheets[mask] = 255
      for (let sub = (mask - 1) & mask; sub > (mask ^ sub); sub = (sub - 1) & mask) {
        if (!states[sub].length) continue
        const other = mask ^ sub
        const count = 1 + sheets[other]
        const cost = cuts[sub] + cuts[other]
        if (count < sheets[mask] || count === sheets[mask] && cost < cuts[mask]) {
          sheets[mask] = count
          cuts[mask] = cost
          pick[mask] = pick[sub]
          rest[mask] = other
        }
      }
    }
  }
  const roots: Layout[] = []
  for (let mask = full; mask; mask = rest[mask]) roots.push(pick[mask])
  return materialize(roots, batch)
}
