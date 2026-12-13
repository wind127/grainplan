import { PatternPool } from './engine/patterns'
import { exactSheets } from './engine/exact'
import { compact } from './engine/layout'
import { search } from './engine/search'
import type { Job, Plan, Sheet } from './types'
import { fits, newSheet, place, prepare, type Batch } from './engine/geometry'

// Fixed comparator: decreasing area, first fit, horizontal split first.
function firstFit({ stock, items, kerf }: Batch): Plan {
  const plan: Plan = { sheets: [] }
  next: for (const item of [...items].sort((a, b) => b.area - a.area)) {
    for (const sheet of plan.sheets) {
      for (let i = 0; i < sheet.waste.length; ++i) {
        const box = sheet.waste[i]
        const piece = item.options.find(p => fits(p, box))
        if (piece) {
          sheet.waste.splice(i, 1)
          place(sheet, box, piece, 'y', kerf)
          continue next
        }
      }
    }
    place(newSheet(plan), stock, item.options[0], 'y', kerf)
  }
  return plan
}

export function baseline(job: Job): Plan {
  return firstFit(prepare(job))
}

function score(plan: Plan): number[] {
  let cuts = 0, largest = 0, length = 0, turns = 0
  for (const sheet of plan.sheets) {
    cuts += sheet.cuts.length
    for (const r of sheet.waste) largest = Math.max(largest, r.w * r.h)
    for (const c of sheet.cuts) length += c.axis === 'x' ? c.h : c.w
    for (const p of sheet.pieces) turns += Number(p.rotated)
  }
  return [plan.sheets.length, cuts, -largest, length, turns]
}

function better(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; ++i) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

export function solve(job: Job): Plan {
  const batch = prepare(job)
  let best = firstFit(batch)
  let rank = score(best)
  const pool = best.sheets.length > 1 && batch.items.length > 8 ? new PatternPool(batch) : null
  if (pool) for (const sheet of best.sheets) pool.add(sheet)
  function consider(plan: Plan) {
    if (pool) for (const sheet of plan.sheets) pool.add(sheet)
    const next = score(plan)
    if (better(next, rank)) {
      best = plan
      rank = next
    }
  }
  consider(compact(best, batch))
  // A one-sheet solution already attains the sheet lower bound.
  if (batch.items.length <= 8 && best.sheets.length > 1) consider(exactSheets(batch))
  search(batch, plan => {
    consider(plan)
    consider(compact(plan, batch))
  }, () => best.sheets.length)
  if (pool && best.sheets.length > 1) {
    const combined = pool.combine()
    if (combined && combined.sheets.length <= best.sheets.length) {
      consider(combined)
      consider(compact(combined, batch))
    }
  }
  const area = (sheet: Sheet) => sheet.pieces.reduce((sum, p) => sum + p.w * p.h, 0)
  best.sheets.sort((a, b) => area(b) - area(a))
  return best
}
