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
      2 * job.trim >= Math.min(job.w, job.h)) return ['原板、修边或锯缝参数无效']
  if (!Array.isArray(job.parts) || !integer(job.parts.length, 1, 60)) return ['清单行数无效']
  const demand = new Map<string, Part>()
  const used = new Map<string, Set<number>>()
  let qty = 0
  for (const p of job.parts) {
    if (!p || typeof p.id !== 'string' || !p.id || demand.has(p.id) ||
        !integer(p.w, 1, 20000) || !integer(p.h, 1, 20000) ||
        !integer(p.qty, 1, 300) || typeof p.rotate !== 'boolean') return ['零件参数无效或编号重复']
    demand.set(p.id, p)
    used.set(p.id, new Set())
    qty += p.qty
  }
  if (qty > 300) return ['超过 300 件']
  if (!plan || !Array.isArray(plan.sheets) || !integer(plan.sheets.length, 1, qty)) return ['用板数量无效']

  const errors: string[] = []
  const root = { x: job.trim, y: job.trim, w: job.w - 2 * job.trim, h: job.h - 2 * job.trim }
  for (const [i, sheet] of plan.sheets.entries()) {
    const label = `第 ${i + 1} 张`
    if (!sheet || !Array.isArray(sheet.cuts) || !Array.isArray(sheet.pieces) ||
        !Array.isArray(sheet.waste) || !sheet.pieces.length) {
      errors.push(`${label} 的数据不完整或没有成品`)
      continue
    }
    const live = new Set([key(root)])
    let balance = area(root)
    for (const [j, c] of sheet.cuts.entries()) {
      const where = `${label}第 ${j + 1} 刀`
      if (!validRect(c) || !live.has(key(c))) {
        errors.push(`${where} 没有对应的完整待切矩形`)
        break
      }
      if (c.axis !== 'x' && c.axis !== 'y') {
        errors.push(`${where} 方向无效`)
        break
      }
      const vertical = c.axis === 'x'
      const start = vertical ? c.x : c.y
      const end = start + (vertical ? c.w : c.h)
      if (!integer(c.at, start + 1, end - 1)) {
        errors.push(`${where} 切位不是矩形内部的整数坐标`)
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
        errors.push(`${label} 的${type}无法匹配唯一的切割结果`)
        return false
      }
      balance -= area(r)
      return true
    }
    for (const p of sheet.pieces) {
      if (!take(p, '成品')) continue
      const part = demand.get(p.id)
      const copies = used.get(p.id)
      if (!part || !copies || !integer(p.copy, 1, part.qty) || copies.has(p.copy)) {
        errors.push(`${label} 的零件编号或副本序号无效、重复`)
        continue
      }
      copies.add(p.copy)
      if (typeof p.rotated !== 'boolean' || (p.rotated && !part.rotate) ||
          p.w !== (p.rotated ? part.h : part.w) || p.h !== (p.rotated ? part.w : part.h)) {
        errors.push(`${label} 的「${part.name}」尺寸或方向不符`)
      }
    }
    for (const r of sheet.waste) take(r, '余料')
    if (live.size) errors.push(`${label} 尚有 ${live.size} 块未登记`)
    if (balance !== 0) errors.push(`${label} 面积不守恒，差值 ${balance} mm²`)
  }
  for (const [id, p] of demand) {
    if (used.get(id)?.size !== p.qty) errors.push(`「${p.name}」数量不符`)
  }
  return errors
}
