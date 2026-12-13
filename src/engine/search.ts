import type { Plan, Rect, Sheet } from '../types'
import { fits, newSheet, place, type Axis, type Batch, type Item, type Piece } from './geometry'

type Policy = 'area' | 'tight' | 'future' | 'rows' | 'columns' | 'balance'
type Key = (item: Item) => number

// Try the difficult pieces first, using several definitions of "difficult".
const keys: Key[] = [
  p => p.area,
  ({ options: [p] }) => Math.max(p.w, p.h),
  ({ options: [p] }) => Math.min(p.w, p.h),
  ({ options: [p] }) => p.w,
  ({ options: [p] }) => p.h,
  ({ options: [p] }) => p.w + p.h,
  p => p.area / p.options.length,
]

// Smallest remaining shapes, ignoring multiplicity. Rectangles that fit none
// of them are certainly lost. A positive value is only an optimistic estimate.
function suffixFrontiers(order: Item[]): Piece[][] {
  const result: Piece[][] = []
  let active: Piece[] = []
  for (let i = order.length - 1; i >= 0; --i) {
    result[i] = active
    for (const p of order[i].options) {
      if (active.some(q => q.w <= p.w && q.h <= p.h)) continue
      active = active.filter(q => q.w < p.w || q.h < p.h)
      active.push(p)
    }
  }
  return result
}

function useful(w: number, h: number, future: Piece[]): number {
  for (const p of future) if (p.w <= w && p.h <= h) return w * h
  return 0
}

function pack(batch: Batch, order: Item[], policy: Policy, limit: number): Plan | null {
  const { stock, kerf } = batch
  const plan: Plan = { sheets: [] }
  const future = policy === 'future' ? suffixFrontiers(order) : null
  for (let step = 0; step < order.length; ++step) {
    const options = order[step].options
    let best = Infinity, tie = Infinity
    let sheet: Sheet | undefined
    let index = -1
    let selected = options[0]
    let axis: Axis = 'x'
    function inspect(candidate: Sheet | undefined, i: number, box: Rect) {
      for (const p of options) {
        if (!fits(p, box)) continue
        const dx = box.w - p.w, dy = box.h - p.h
        const area = box.w * box.h
        let vertical = (dx - kerf) * box.h >= (dy - kerf) * box.w
        let score = area
        let second = Math.min(dx, dy)
        switch (policy) {
          case 'tight':
            score = second
            second = area
            break
          case 'future': {
            const remaining = future![step]
            const x = useful(dx - kerf, box.h, remaining) + useful(p.w, dy - kerf, remaining)
            const y = useful(box.w, dy - kerf, remaining) + useful(dx - kerf, p.h, remaining)
            score = area - Math.max(x, y)
            second = area
            if (x !== y) vertical = x > y
            break
          }
          case 'rows':
            score = dy
            second = dx
            vertical = false
            break
          case 'columns':
            score = dx
            second = dy
            vertical = true
            break
          case 'balance':
            score = Math.max(dx, dy)
            second = Math.min(dx, dy)
            vertical = dx < dy
            break
        }
        if (score < best || score === best && second < tie) {
          best = score
          tie = second
          sheet = candidate
          index = i
          selected = p
          axis = vertical ? 'x' : 'y'
        }
      }
    }
    for (const candidate of plan.sheets) {
      const spaces = candidate.waste
      for (let i = 0; i < spaces.length; ++i) inspect(candidate, i, spaces[i])
    }
    if (index < 0) {
      if (plan.sheets.length >= limit) return null
      inspect(undefined, -1, stock)
      place(newSheet(plan), stock, selected, axis, kerf)
    } else {
      const [box] = sheet!.waste.splice(index, 1)
      place(sheet!, box, selected, axis, kerf)
    }
  }
  return plan
}

export function search(batch: Batch, consider: (plan: Plan) => void, limit: () => number) {
  const seen = new Set<string>()
  const variants = ['area', 'tight', 'future', 'rows', 'columns', 'balance'] as const
  for (const key of keys) {
    const order = [...batch.items].sort((a, b) => key(b) - key(a) || b.area - a.area)
    const signature = JSON.stringify(order.map(item => item.options[0].id))
    if (seen.has(signature)) continue
    seen.add(signature)
    for (const policy of variants) {
      const plan = pack(batch, order, policy, batch.items.length <= 60 ? Infinity : limit())
      if (plan) consider(plan)
    }
  }
  const n = batch.items.length
  if (n <= 8 || n > 100 || limit() < 2) return
  // Explore different line priorities while keeping equal copies together.
  // Use a local generator, so neither previous solves nor the clock affect it.
  let seed = 12345
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  for (let i = 0; i < Math.min(24, 900 / n); ++i) {
    const key = keys[i % keys.length]
    const factors = new Map<string, number>()
    const order = batch.items.map(item => {
      const id = item.options[0].id
      if (!factors.has(id)) factors.set(id, 0.5 + random())
      return { item, weight: key(item) * factors.get(id)! }
    }).sort((a, b) => b.weight - a.weight).map(({ item }) => item)
    const plan = pack(batch, order, variants[i % variants.length], Infinity)
    if (plan) consider(plan)
  }
}
