import type { Job, Part } from '../src/types'

export const sizes = { Edge: 20, Tiny: 120, Dev: 240, BlindTiny: 60, Blind: 160 }
export type Group = keyof typeof sizes
export type Case = { id: string; group: Group; kind: string; job: Job }
const seeds = { Tiny: 0x21a48c03, Dev: 0x783d061b, BlindTiny: 0xd9b35241, Blind: 0x41b609ad }

type Row = [number, number, number?, boolean?]
const confirmSeeds = { Tiny: 0x0cbf1935, Dev: 0xf27ce156, BlindTiny: 0x7430b682, Blind: 0xad8e04cb }

function board(title: string, w: number, h: number, kerf: number, trim: number, rows: Row[]): Job {
  const parts = rows.map(([w, h, qty = 1, rotate = false], index): Part => ({
    id: String(index + 1), name: `面板 ${index + 1}`, w, h, qty, rotate
  }))
  return { title, w, h, kerf, trim, parts }
}

function edges(): Job[] {
  return [
    board('单件整板', 2440, 1220, 3, 0, [[2440, 1220]]),
    board('仅转向可放', 2440, 1220, 3, 0, [[1220, 2440, 1, true]]),
    board('零锯缝平铺', 1200, 800, 0, 0, [[300, 200, 16]]),
    board('末端不足锯缝', 1000, 600, 4, 0, [[999, 598, 3]]),
    board('恰好余一锯缝', 1000, 600, 4, 0, [[996, 596, 3]]),
    board('剩一毫米', 1000, 600, 4, 0, [[995, 595]]),
    board('锯缝刚好容纳', 1003, 600, 3, 0, [[500, 600, 2]]),
    board('差一毫米放不下', 1002, 600, 3, 0, [[500, 600, 2]]),
    board('锁向损失', 1000, 500, 0, 0, [[500, 400], [400, 500], [500, 100]]),
    board('规格相同编号相异', 1010, 1010, 0, 5, [[500, 500, 2], [500, 500, 2, true]]),
    board('最大修边', 401, 401, 20, 200, [[1, 1, 2]]),
    board('最小尺寸', 1, 1, 0, 0, [[1, 1]]),
    board('最大尺寸', 20000, 20000, 20, 200, [[9790, 9790, 4], [5000, 11000, 3, true]]),
    board('极窄余料', 1800, 1000, 3, 2, [[1792, 990], [995, 1790, 1, true]]),
    board('交替长短', 2200, 1100, 3, 5, [[2180, 91, 8], [85, 1080, 7], [201, 201, 3]]),
    board('六十行', 2400, 1200, 4, 5,
      Array.from({ length: 60 }, (_, i): Row => [170 + i * 8, 90 + i * 3, 1, i % 2 === 0])),
    board('三百件小板', 2440, 1220, 3, 0, [[120, 80, 300, true]]),
    board('三百张整板', 2440, 1220, 3, 8, [[2424, 1204, 300]]),
    board('同尺寸锁向和可转混合', 1200, 650, 5, 5, [[410, 305, 6], [410, 305, 6, true]]),
    board('窄板与宽锯缝', 125, 18, 20, 3, [[8, 10, 11, true], [5, 5, 5]])
  ]
}

// Each case starts from its own stream, so reproduction does not depend on filter order.
function random(seed: number, index: number) {
  let state = (seed ^ Math.imul(index + 1, 0x9e3779b9)) || 1
  return (low: number, high: number) => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return low + Math.floor((state >>> 0) / 0x100000000 * (high - low + 1))
  }
}
type Rng = ReturnType<typeof random>

function tiny(r: Rng, index: number): Job {
  const w = r(8, 22), h = r(7, 19), trim = r(0, 2), kerf = r(0, 2)
  const rows: Row[] = []
  const limit = index % 6 + 2
  for (let n = 0; n < limit;) {
    const qty = n + 2 <= limit && r(0, 4) === 0 ? 2 : 1
    const rotate = r(0, 1) === 1
    const x = r(1, w), y = r(1, h)
    rows.push(rotate && r(0, 1) ? [y, x, qty, true] : [x, y, qty, rotate])
    n += qty
  }
  return board('微型排样', w + 2 * trim, h + 2 * trim, kerf, trim, rows)
}

const families = ['混合', '长条', '批量', '大件', '临界分割']
function regular(r: Rng, index: number): Job {
  const family = index % families.length
  const w = r(16, 28) * 100, h = r(9, 15) * 100
  const kerf = r(1, 5), trim = r(0, 12)
  const x = w - 2 * trim, y = h - 2 * trim
  const count = family === 2 ? r(3, 6) : r(6, 14)
  const rows: Row[] = []
  const fraction = (size: number, lo: number, hi: number) => Math.floor(size * r(lo, hi) / 100)
  const near = (size: number, n: number) =>
    Math.floor((size - kerf * (n - 1)) / n) + r(-4, 4)
  for (let i = 0; i < count; i++) {
    const qty = family === 2 ? r(4, 10) : r(1, 4)
    const rotate = r(1, 10) <= 6
    let a: number, b: number
    switch (family) {
      case 0: a = fraction(x, 10, 78); b = fraction(y, 10, 73); break
      case 1: a = fraction(x, 37, 93); b = fraction(y, 4, 18); break
      case 2: a = fraction(x, 11, 43); b = fraction(y, 18, 62); break
      case 3: a = fraction(x, 39, 92); b = fraction(y, 29, 86); break
      default: a = near(x, r(2, 4)); b = near(y, r(2, 5))
    }
    rows.push(rotate && r(0, 1) ? [b, a, qty, true] : [a, b, qty, rotate])
  }
  return board(families[family], w, h, kerf, trim, rows)
}

export function cases(devOnly: boolean, confirm = false): Case[] {
  const streams = confirm ? confirmSeeds : seeds
  const samples: Case[] = []
  const boundary = edges()
  for (const group of Object.keys(sizes) as Group[]) {
    if (devOnly && group.startsWith('Blind')) continue
    const build = group.endsWith('Tiny') ? tiny : regular
    const count = group === 'Edge' ? boundary.length : sizes[group]
    for (let i = 0; i < count; i++) {
      const job = group === 'Edge' ? boundary[i] : build(random(streams[group], i), i)
      const id = group + '-' + String(i + 1).padStart(3, '0')
      samples.push({ group, id, kind: job.title, job: { ...job, title: id } })
    }
  }
  return samples
}
