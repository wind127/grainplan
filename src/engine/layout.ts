import type { Plan, Rect, Sheet } from '../types'
import { newSheet, split, type Axis, type Batch, type Piece } from './geometry'

interface Size { w: number; h: number; cuts: number }
type Leaf = Size & { piece: Piece }
type Fork = Size & { axis: Axis; a: Layout; b: Layout }
export type Layout = Leaf | Fork

export function leaf(piece: Piece): Layout {
  return { w: piece.w, h: piece.h, cuts: 0, piece }
}

// Tight bounding box of a slicing tree. An unmatched side needs one extra cut.
export function join(a: Layout, b: Layout, axis: Axis, kerf: number): Layout {
  const vertical = axis === 'x'
  return {
    a, b, axis,
    w: vertical ? a.w + kerf + b.w : Math.max(a.w, b.w),
    h: vertical ? Math.max(a.h, b.h) : a.h + kerf + b.h,
    cuts: a.cuts + b.cuts + 1 + Number(vertical ? a.h !== b.h : a.w !== b.w),
  }
}

function crop(sheet: Sheet, box: Rect, axis: Axis, node: Layout, kerf: number): Rect {
  const [kept, offcut] = split(sheet, box, axis, axis === 'x' ? node.w : node.h, kerf)
  if (offcut) sheet.waste.push(offcut)
  return kept
}

function emit(sheet: Sheet, box: Rect, node: Layout, kerf: number) {
  // Cut off the larger reusable rectangle first, before separating any children.
  if ((box.w - node.w - kerf) * box.h >= (box.h - node.h - kerf) * box.w) {
    box = crop(sheet, crop(sheet, box, 'x', node, kerf), 'y', node, kerf)
  } else {
    box = crop(sheet, crop(sheet, box, 'y', node, kerf), 'x', node, kerf)
  }
  if ('piece' in node) {
    sheet.pieces.push({ ...box, ...node.piece })
    return
  }
  const size = node.axis === 'x' ? node.a.w : node.a.h
  const [a, b] = split(sheet, box, node.axis, size, kerf)
  if (!b) throw new Error('内部错误，切割树缺少子矩形')
  emit(sheet, a, node.a, kerf)
  emit(sheet, b, node.b, kerf)
}

export function materialize(roots: Layout[], { stock, kerf }: Batch): Plan {
  const plan: Plan = { sheets: [] }
  for (const root of roots) emit(newSheet(plan), stock, root, kerf)
  return plan
}

// Whole-sheet groups may fit next to each other once their offcuts are removed.
// A merged envelope only grows along either axis. There is no need to revisit
// rejected pairs since neither dimension can become smaller after a merge.
function fuse(roots: Layout[], { stock, kerf }: Batch) {
  for (let i = 0; i < roots.length; ++i) {
    for (let j = i + 1; j < roots.length; ++j) {
      const a = roots[i], b = roots[j]
      const x = a.w + kerf + b.w, y = a.h + kerf + b.h
      if (x > stock.w && y > stock.h) continue
      const vertical = y > stock.h || x <= stock.w && x * Math.max(a.h, b.h) <= y * Math.max(a.w, b.w)
      roots[i] = join(a, b, vertical ? 'x' : 'y', kerf)
      roots.splice(j--, 1)
    }
  }
}

// Fold a first-fit partition back into a tree, discarding all empty branches.
// The near child shares its parent's top-left corner, the far child never does.
export function compact(plan: Plan, batch: Batch): Plan {
  const roots = plan.sheets.map(({ cuts, pieces }) => {
    const trees = new Map<number, Layout>()
    const stride = batch.stock.w + batch.stock.x + 1
    for (const { x, y, ...piece } of pieces) trees.set(x + y * stride, leaf(piece))
    for (let i = cuts.length - 1; i >= 0; --i) {
      const { x, y, w, h, axis, at } = cuts[i]
      const low = x + y * stride
      const edge = at + batch.kerf
      if (edge >= (axis === 'x' ? x + w : y + h)) continue
      const high = axis === 'x' ? edge + y * stride : x + edge * stride
      const other = trees.get(high)
      if (!other) continue
      trees.set(low, join(trees.get(low)!, other, axis, batch.kerf))
      trees.delete(high)
    }
    return trees.get(batch.stock.x + batch.stock.y * stride)!
  })
  fuse(roots, batch)
  return materialize(roots, batch)
}
