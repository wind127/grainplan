import { tr } from './language'
import type { Job, Plan, Rect, Cut } from './types'

export const area = (r: Pick<Rect, 'w' | 'h'>) => r.w * r.h
export const dim = (r: Pick<Rect, 'w' | 'h'>) => r.w + ' × ' + r.h
export const pct = (ratio: number) => (ratio * 100).toFixed(1) + '%'
export function summary(job: Job, plan: Plan) {
  const pieces = plan.sheets.flatMap((s) => s.pieces)
  const gross = area(job) * plan.sheets.length
  const netUnit = (job.w - 2 * job.trim) * (job.h - 2 * job.trim)
  const product = pieces.reduce((n, r) => n + area(r), 0)
  const waste = plan.sheets
    .flatMap((s, i) => s.waste.map((r) => ({ ...r, i })))
    .sort((a, b) => area(b) - area(a))
  const leftover = waste.reduce((v, r) => v + area(r), 0)
  const trim = gross - plan.sheets.length * netUnit
  const cuts = plan.sheets.flatMap((s) => s.cuts)
  const travel = cuts.reduce((v, c) => v + (c.axis === 'x' ? c.h : c.w), 0)
  return {
    sheets: plan.sheets.length,
    pieces: pieces.length,
    cuts: cuts.length,
    product,
    lower: Math.ceil(product / netUnit),
    waste,
    gross,
    trim,
    leftover,
    travel,
    loss: gross - trim - leftover - product,
    efficiency: product / gross,
  }
}

export function instruction(c: Cut) {
  const x = c.axis === 'x'
  return {
    direction: x ? tr('竖切', 'Vertical') : tr('横切', 'Horizontal'),
    edge: x ? tr('左', 'left') : tr('上', 'top'),
    distance: c.at - (x ? c.x : c.y),
  }
}

// Stage n contains n finished cuts. The next live rectangle is highlighted.
export function afterCuts(job: Job, cuts: Cut[], count: number) {
  const live: Rect[] = [{ x: job.trim, y: job.trim, w: job.w - job.trim * 2, h: job.h - job.trim * 2 }]
  for (const c of cuts.slice(0, count)) {
    const idx = live.findIndex((r) => r.x === c.x && r.y === c.y && r.w === c.w && r.h === c.h)
    if (idx < 0) throw new Error(tr('找不到待切矩形', 'Cannot find the block for this cut.'))
    const [r] = live.splice(idx, 1)
    const next = c.at + job.kerf
    if (c.axis === 'x') {
      live.push({ ...r, w: c.at - c.x })
      if (next < c.x + c.w) live.push({ ...r, x: next, w: c.x + c.w - next })
    } else {
      live.push({ ...r, h: c.at - c.y })
      if (next < c.y + c.h) live.push({ ...r, y: next, h: c.y + c.h - next })
    }
  }
  return live
}

export const color = (i: number) =>
  ['#eec790', '#95caba', '#a6c8dd', '#ecac8c', '#afc89c', '#c5b4d8', '#e4cc78', '#e0a8ad'][i % 8]
export const code = (i: number): string =>
  (i >= 26 ? code(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
