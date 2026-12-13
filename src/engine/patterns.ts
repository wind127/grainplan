import type { Plan, Sheet } from '../types'
import { type Batch, type Item } from './geometry'
import { join, leaf, materialize, type Layout } from './layout'

interface Pattern {
  sheet: Sheet
  needs: [number, number][]
  area: number
  code: number
}

interface Choice {
  pattern: Pattern
  next?: Choice
  sheets: number
  cuts: number
}

// Keep the cheapest example of each single-sheet bill of materials. Patterns
// from different search orders can be mixed, and a good one may be reused.
export class PatternPool {
  private readonly lines: Item[] = []
  private readonly quantities: number[] = []
  private readonly ids = new Map<string, number>()
  private readonly weights: number[] = []
  private readonly smallCode: boolean
  private readonly patterns = new Map<string | number, Pattern>()

  constructor(private readonly batch: Batch) {
    for (const item of batch.items) {
      const id = item.options[0].id
      if (!this.ids.has(id)) {
        this.ids.set(id, this.lines.length)
        this.quantities.push(0)
        this.lines.push(item)
      }
      this.quantities[this.ids.get(id)!]++
    }
    let radix = 1
    for (const qty of this.quantities) {
      this.weights.push(radix)
      radix *= qty + 1
    }
    this.smallCode = Number.isSafeInteger(radix)
  }

  private code(counts: number[]): number {
    return this.smallCode ? counts.reduce((sum, n, i) => sum + n * this.weights[i], 0) : 0
  }

  add(sheet: Sheet) {
    const counts = new Array<number>(this.lines.length).fill(0)
    let area = 0
    for (const p of sheet.pieces) {
      counts[this.ids.get(p.id)!]++
      area += p.w * p.h
    }
    const code = this.code(counts)
    const key = this.smallCode ? code : counts.join(',')
    const existing = this.patterns.get(key)
    if (existing && existing.sheet.cuts.length <= sheet.cuts.length) return
    const needs: [number, number][] = []
    for (let i = 0; i < counts.length; ++i) if (counts[i]) needs.push([i, counts[i]])
    this.patterns.set(key, { sheet, needs, area, code })
  }

  private addRoot(node: Layout) {
    if (node.w <= this.batch.stock.w && node.h <= this.batch.stock.h) {
      this.add(materialize([node], this.batch).sheets[0])
    }
  }

  private seed() {
    // Singletons ensure that every state can be completed. Supplement rare
    // combinations which greedy orderings may otherwise never discover.
    for (let i = 0; i < this.lines.length; ++i) {
      for (const a of this.lines[i].options.map(leaf)) {
        this.addRoot(a)
        if (this.lines.length > 18) continue
        for (let j = i; j < this.lines.length; ++j) {
          if (i === j && this.quantities[i] < 2) continue
          for (const b of this.lines[j].options.map(leaf)) {
            this.addRoot(join(a, b, 'x', this.batch.kerf))
            this.addRoot(join(a, b, 'y', this.batch.kerf))
          }
        }
      }
    }
  }

  combine(): Plan | null {
    this.seed()
    const byLine: Pattern[][] = this.lines.map(() => [])
    for (const p of this.patterns.values()) {
      for (const [line] of p.needs) byLine[line].push(p)
    }
    for (const list of byLine) list.sort((a, b) => b.area - a.area || a.sheet.cuts.length - b.sheet.cuts.length)
    const priorities = this.lines.map((_, i) => i).sort((a, b) => byLine[a].length - byLine[b].length)

    // Mixed-radix keys are exact up to Number.MAX_SAFE_INTEGER. Larger bills
    // use a string of counts. A fixed exploration budget makes runs repeatable.
    const remaining = [...this.quantities]
    const memo = new Map<string | number, Choice>()
    const capacity = this.batch.stock.w * this.batch.stock.h
    let budget = 2000
    function fits(p: Pattern) {
      for (const [line, qty] of p.needs) if (remaining[line] < qty) return false
      return true
    }
    const visit = (area: number, code: number): Choice | undefined => {
      const key = this.smallCode ? code : remaining.join(',')
      const cached = memo.get(key)
      if (cached) return cached
      if (budget-- <= 0) return undefined
      const pivot = priorities.find(i => remaining[i] > 0)!
      let best: Choice | undefined
      for (const pattern of byLine[pivot]) {
        const rest = area - pattern.area
        if (best && 1 + Math.ceil(rest / capacity) > best.sheets) break
        if (!fits(pattern)) continue
        for (const [i, n] of pattern.needs) remaining[i] -= n
        const next = rest ? visit(rest, code - pattern.code) : undefined
        for (const [i, n] of pattern.needs) remaining[i] += n
        if (rest && !next) continue
        const sheets = 1 + (next?.sheets ?? 0)
        const cuts = pattern.sheet.cuts.length + (next?.cuts ?? 0)
        if (!best || sheets < best.sheets || sheets === best.sheets && cuts < best.cuts) {
          best = { pattern, next, sheets, cuts }
        }
      }
      if (best) memo.set(key, best)
      return best
    }

    let choice = visit(this.batch.items.reduce((a, b) => a + b.area, 0), this.code(remaining))
    if (!choice) return null
    const copies = this.lines.map(() => 0)
    const sheets: Sheet[] = []
    while (choice) {
      const { pieces, cuts, waste } = choice.pattern.sheet
      sheets.push({
        pieces: pieces.map(p => ({ ...p, copy: ++copies[this.ids.get(p.id)!] })),
        cuts: cuts.map(c => ({ ...c })),
        waste: waste.map(w => ({ ...w })),
      })
      choice = choice.next
    }
    return { sheets }
  }
}
