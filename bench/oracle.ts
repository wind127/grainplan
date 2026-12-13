import type { Job } from '../src/types'

/**
 * Minimum sheet count by exhaustive integer-coordinate slicing.
 * Independent from the production engine and its plan representation.
 * Restricted to small synthetic boards to bound enumeration cost.
 */
export function minimumSheets(job: Job): number {
  const parts = job.parts.flatMap(p => Array.from({ length: p.qty }, () => p))
  const width = job.w - 2 * job.trim, height = job.h - 2 * job.trim
  if (parts.length < 1 || parts.length > 7 || Math.max(width, height) > 32) {
    throw Error('穷举仅支持 1 至 7 件、净边长至多 32 的样本')
  }
  const all = (1 << parts.length) - 1
  const area = new Int32Array(all + 1)
  for (let s = 1; s <= all; s++) {
    const first = s & -s
    const part = parts[Math.log2(first)]
    area[s] = area[s ^ first] + part.w * part.h
  }

  // Positive or negative memo entries remember feasibility for a sub-board.
  const memo = new Int8Array((all + 1) * (width + 1) * (height + 1))
  function fits(s: number, w: number, h: number): boolean {
    if (area[s] > w * h) return false
    const index = ((s * (width + 1)) + w) * (height + 1) + h
    if (memo[index]) return memo[index] > 0
    memo[index] = -1
    for (let rest = s; rest; rest &= rest - 1) {
      const p = parts[Math.log2(rest & -rest)]
      if (!(p.w <= w && p.h <= h) && !(p.rotate && p.h <= w && p.w <= h)) return false
    }
    if (!(s & (s - 1))) {
      memo[index] = 1
      return true
    }
    // Mirroring the entire cut puts the lowest-numbered piece on side A.
    for (let a = (s - 1) & s; a; a = (a - 1) & s) {
      if (!(a & (s & -s))) continue
      const b = s ^ a
      for (let x = Math.ceil(area[a] / h); x <= w - job.kerf - Math.ceil(area[b] / h); x++) {
        if (fits(a, x, h) && fits(b, w - x - job.kerf, h)) {
          memo[index] = 1
          return true
        }
      }
      for (let y = Math.ceil(area[a] / w); y <= h - job.kerf - Math.ceil(area[b] / w); y++) {
        if (fits(a, w, y) && fits(b, w, h - y - job.kerf)) {
          memo[index] = 1
          return true
        }
      }
    }
    return false
  }

  const fewest = new Float64Array(all + 1)
  for (let s = 1; s <= all; s++) {
    if (fits(s, width, height)) {
      fewest[s] = 1
      continue
    }
    fewest[s] = Infinity
    for (let a = (s - 1) & s; a; a = (a - 1) & s) {
      fewest[s] = Math.min(fewest[s], fewest[a] + fewest[s ^ a])
    }
  }
  if (!Number.isFinite(fewest[all])) throw Error('订单不可行')
  return fewest[all]
}
