import type { Cut, Job, Plan, Rect, Sheet } from '../types'

export type Axis = Cut['axis']
export interface Piece {
  id: string
  copy: number
  w: number
  h: number
  rotated: boolean
}

export interface Item {
  area: number
  options: Piece[]
}

export interface Batch {
  stock: Rect
  kerf: number
  items: Item[]
}

export function fits(piece: Piece, box: Rect): boolean {
  return piece.w <= box.w && piece.h <= box.h
}

function checkInt(n: number, min: number, max: number, label: string) {
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${label}应是 ${min} 到 ${max} 之间的整数`)
  }
}

export function prepare(job: Job): Batch {
  const { w, h, trim, kerf, parts } = job
  checkInt(w, 1, 20000, '原板长度')
  checkInt(h, 1, 20000, '原板宽度')
  checkInt(trim, 0, 200, '单侧修边量')
  checkInt(kerf, 0, 20, '锯缝')
  const stock = { x: trim, y: trim, w: w - 2 * trim, h: h - 2 * trim }
  if (stock.w < 1 || stock.h < 1) throw new Error('修边后没有可用板材')
  if (!Array.isArray(parts)) throw new Error('缺少零件清单')
  checkInt(parts.length, 1, 60, '零件行数')
  const ids = new Set<string>()
  const items: Item[] = []
  for (const part of parts) {
    const { id, w, h, qty, rotate } = part
    if (typeof id !== 'string' || !id.length || ids.has(id)) throw new Error('零件编号为空或重复')
    ids.add(id)
    checkInt(w, 1, 20000, '零件长度')
    checkInt(h, 1, 20000, '零件宽度')
    checkInt(qty, 1, 300, '零件数量')
    if (items.length + qty > 300) throw new Error('零件总数最多 300 件')
    if (typeof rotate !== 'boolean') throw new Error('请指定零件是否可旋转')
    for (let copy = 1; copy <= qty; ++copy) {
      const options = [{ id, copy, w, h, rotated: false }]
      if (rotate && w !== h) options.push({ id, copy, w: h, h: w, rotated: true })
      const allowed = options.filter(p => fits(p, stock))
      if (!allowed.length) throw new Error(`零件「${part.name || id}」放不进修边后的原板`)
      items.push({ area: w * h, options: allowed })
    }
  }
  return { stock, kerf, items }
}

export function newSheet(plan: Plan): Sheet {
  const sheet: Sheet = { pieces: [], cuts: [], waste: [] }
  plan.sheets.push(sheet)
  return sheet
}

// Split one current leaf. The kerf always lies on the far side of the retained part.
export function split(
  sheet: Sheet, box: Rect, axis: Axis, size: number, kerf: number,
): [Rect, Rect | null] {
  const side = axis === 'x' ? 'w' : 'h'
  const rest = box[side] - size
  if (rest === 0) return [box, null]
  const at = box[axis] + size
  sheet.cuts.push({ ...box, axis, at })
  return [
    { ...box, [side]: size },
    rest > kerf ? { ...box, [axis]: at + kerf, [side]: rest - kerf } : null,
  ]
}

export function place(sheet: Sheet, box: Rect, piece: Piece, first: Axis, kerf: number) {
  const [strip, a] = split(sheet, box, first, first === 'x' ? piece.w : piece.h, kerf)
  const [leaf, b] = first === 'x'
    ? split(sheet, strip, 'y', piece.h, kerf)
    : split(sheet, strip, 'x', piece.w, kerf)
  if (a) sheet.waste.push(a)
  if (b) sheet.waste.push(b)
  sheet.pieces.push({ ...leaf, ...piece })
}
