import { tr } from './language'
import type { Job, Part, Plan, Rect } from './types'

const integer = (n: number, min: number, max: number) =>
  Number.isSafeInteger(n) && n >= min && n <= max

const key = (r: Rect) => [r.x, r.y, r.w, r.h].join(',')
const area = (r: Rect) => r.w * r.h
const validRect = (r: Rect) => r != null && integer(r.x, 0, 20000) &&
  integer(r.y, 0, 20000) && integer(r.w, 1, 20000) && integer(r.h, 1, 20000)

/**
 * Replay the model from raw inputs, independent of the production solver.
 * A live leaf can be consumed exactly once, either by a cut or in the output.
 */
export function audit(job: Job, plan: Plan): string[] {
  if (!job || !integer(job.w, 1, 20000) || !integer(job.h, 1, 20000) ||
      !integer(job.trim, 0, 200) || !integer(job.kerf, 0, 20) ||
      2 * job.trim >= Math.min(job.w, job.h)) return [tr("原板、修边或锯缝参数无效", "Invalid stock, trim or kerf")]
  if (!Array.isArray(job.parts) || !integer(job.parts.length, 1, 60)) return [tr("清单行数无效", "Invalid number of rows")]
  const demand = new Map<string, Part>()
  const used = new Map<string, Set<number>>()
  let qty = 0
  for (const p of job.parts) {
    if (!p || typeof p.id !== 'string' || !p.id || demand.has(p.id) ||
        !integer(p.w, 1, 20000) || !integer(p.h, 1, 20000) ||
        !integer(p.qty, 1, 300) || typeof p.rotate !== 'boolean') return [tr("零件参数无效或编号重复", "Invalid part or duplicate ID")]
    demand.set(p.id, p)
    used.set(p.id, new Set())
    qty += p.qty
  }
  if (qty > 300) return [tr("超过 300 件", "More than 300 parts")]
  if (!plan || !Array.isArray(plan.sheets) || !integer(plan.sheets.length, 1, qty)) return [tr("用板数量无效", "Invalid sheet count")]

  const errors: string[] = []
  const root = { x: job.trim, y: job.trim, w: job.w - 2 * job.trim, h: job.h - 2 * job.trim }
  for (const [i, sheet] of plan.sheets.entries()) {
    const label = tr(`第 ${i + 1} 张`, `Sheet ${i + 1}`)
    if (!sheet || !Array.isArray(sheet.cuts) || !Array.isArray(sheet.pieces) ||
        !Array.isArray(sheet.waste) || !sheet.pieces.length) {
      errors.push(tr(`${label} 的数据不完整或没有成品`, `${label} is missing data or has no finished parts`))
      continue
    }
    const live = new Set([key(root)])
    let balance = area(root)
    for (const [j, c] of sheet.cuts.entries()) {
      const where = tr(`${label}第 ${j + 1} 刀`, `${label}, cut ${j + 1}`)
      if (!validRect(c) || !live.has(key(c))) {
        errors.push(tr(`${where} 没有对应的完整待切矩形`, `${where} has no matching uncut rectangle`))
        break
      }
      if (c.axis !== 'x' && c.axis !== 'y') {
        errors.push(tr(`${where} 方向无效`, `${where} has an invalid direction`))
        break
      }
      const vertical = c.axis === 'x'
      const start = vertical ? c.x : c.y
      const end = start + (vertical ? c.w : c.h)
      if (!integer(c.at, start + 1, end - 1)) {
        errors.push(tr(`${where} 切位不是矩形内部的整数坐标`, `${where} must be at a whole millimeter inside the rectangle`))
        break
      }
      live.delete(key(c))
      const next = c.at + job.kerf
      balance -= Math.min(end - c.at, job.kerf) * (vertical ? c.h : c.w)
      if (vertical) {
        live.add(key({ ...c, w: c.at - c.x }))
        if (next < end) live.add(key({ ...c, x: next, w: end - next }))
      } else {
        live.add(key({ ...c, h: c.at - c.y }))
        if (next < end) live.add(key({ ...c, y: next, h: end - next }))
      }
    }

    const take = (r: Rect, type: string) => {
      if (!validRect(r) || !live.delete(key(r))) {
        errors.push(tr(`${label} 的${type}无法匹配唯一的切割结果`, `${label} cannot match the ${type} to a unique cut result`))
        return false
      }
      balance -= area(r)
      return true
    }
    for (const p of sheet.pieces) {
      if (!take(p, tr("成品", "finished part"))) continue
      const part = demand.get(p.id)
      const copies = used.get(p.id)
      if (!part || !copies || !integer(p.copy, 1, part.qty) || copies.has(p.copy)) {
        errors.push(tr(`${label} 的零件编号或副本序号无效、重复`, `${label} has an invalid or duplicate part ID or copy number`))
        continue
      }
      copies.add(p.copy)
      if (typeof p.rotated !== 'boolean' || (p.rotated && !part.rotate) ||
          p.w !== (p.rotated ? part.h : part.w) || p.h !== (p.rotated ? part.w : part.h)) {
        errors.push(tr(`${label} 的「${part.name}」尺寸或方向不符`, `${label} has the wrong dimensions or orientation for “${part.name}”`))
      }
    }
    for (const r of sheet.waste) take(r, tr("余料", "offcut"))
    if (live.size) errors.push(tr(`${label} 尚有 ${live.size} 块未登记`, `${label} has ${live.size} unaccounted pieces`))
    if (balance !== 0) errors.push(tr(`${label} 面积不守恒，差值 ${balance} mm²`, `${label} has an area discrepancy of ${balance} mm²`))
  }
  for (const [id, p] of demand) {
    if (used.get(id)?.size !== p.qty) errors.push(tr(`「${p.name}」数量不符`, `Wrong quantity for “${p.name}”`))
  }
  return errors
}
