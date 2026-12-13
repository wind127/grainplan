import type { Job, Part, Plan } from './types'

// A constructive upper bound. No solver helpers are used to assemble the witness.
function part(id: string, w: number, h: number, qty = 1, rotate = false): Part {
  return { id, name: id, w, h, qty, rotate }
}

export const nine: Job = {
  title: '错缝双列',
  w: 1213,
  h: 913,
  trim: 5,
  kerf: 3,
  parts: [
    part('A', 200, 300),
    part('B', 297, 300),
    part('C', 350, 600),
    part('D', 147, 600),
    part('E', 500, 400),
    part('F', 197, 400),
    part('G', 100, 500),
    part('H', 264, 500),
    part('I', 330, 500),
  ],
}

export const witness: Plan = {
  sheets: [
    {
      cuts: [
        { x: 5, y: 5, w: 1203, h: 903, axis: 'x', at: 505 },
        { x: 5, y: 5, w: 500, h: 903, axis: 'y', at: 305 },
        { x: 5, y: 5, w: 500, h: 300, axis: 'x', at: 205 },
        { x: 5, y: 308, w: 500, h: 600, axis: 'x', at: 355 },
        { x: 508, y: 5, w: 700, h: 903, axis: 'y', at: 405 },
        { x: 508, y: 5, w: 700, h: 400, axis: 'x', at: 1008 },
        { x: 508, y: 408, w: 700, h: 500, axis: 'x', at: 608 },
        { x: 611, y: 408, w: 597, h: 500, axis: 'x', at: 875 },
      ],
      pieces: [
        { x: 5, y: 5 },
        { x: 208, y: 5 },
        { x: 5, y: 308 },
        { x: 358, y: 308 },
        { x: 508, y: 5 },
        { x: 1011, y: 5 },
        { x: 508, y: 408 },
        { x: 611, y: 408 },
        { x: 878, y: 408 },
      ].map(({ x, y }, i) => {
        const { id, w, h } = nine.parts[i]
        return { x, y, id, w, h, copy: 1, rotated: false }
      }),
      waste: [],
    },
  ],
}

// The input dimensions and the witness cuts are independent constants.
const dims = [
  [400, 200],
  [400, 247],
  [597, 320],
  [597, 127],
  [630, 250],
  [630, 497],
  [367, 326],
  [367, 421],
  [520, 450],
  [520, 227],
  [877, 198],
  [877, 479],
  [805, 221],
  [805, 296],
  [592, 337],
  [592, 180],
]
export const sixteen: Job = {
  ...nine,
  title: '交错四层',
  w: 2413,
  h: 1213,
  parts: dims.map(([w, h], i) => part(String.fromCharCode(65 + i), w, h)),
}
export const manual: Plan = {
  sheets: [
    {
      cuts: [
        { x: 5, y: 5, w: 2403, h: 1203, axis: 'x', at: 1005 },
        { x: 5, y: 5, w: 1000, h: 1203, axis: 'y', at: 455 },
        { x: 1008, y: 5, w: 1400, h: 1203, axis: 'y', at: 685 },
        { x: 5, y: 5, w: 1000, h: 450, axis: 'x', at: 405 },
        { x: 5, y: 458, w: 1000, h: 750, axis: 'x', at: 635 },
        { x: 1008, y: 5, w: 1400, h: 680, axis: 'x', at: 1528 },
        { x: 1008, y: 688, w: 1400, h: 520, axis: 'x', at: 1813 },
        { x: 5, y: 5, w: 400, h: 450, axis: 'y', at: 205 },
        { x: 408, y: 5, w: 597, h: 450, axis: 'y', at: 325 },
        { x: 5, y: 458, w: 630, h: 750, axis: 'y', at: 708 },
        { x: 638, y: 458, w: 367, h: 750, axis: 'y', at: 784 },
        { x: 1008, y: 5, w: 520, h: 680, axis: 'y', at: 455 },
        { x: 1531, y: 5, w: 877, h: 680, axis: 'y', at: 203 },
        { x: 1008, y: 688, w: 805, h: 520, axis: 'y', at: 909 },
        { x: 1816, y: 688, w: 592, h: 520, axis: 'y', at: 1025 },
      ],
      pieces: [
        [5, 5],
        [5, 208],
        [408, 5],
        [408, 328],
        [5, 458],
        [5, 711],
        [638, 458],
        [638, 787],
        [1008, 5],
        [1008, 458],
        [1531, 5],
        [1531, 206],
        [1008, 688],
        [1008, 912],
        [1816, 688],
        [1816, 1028],
      ].map(([x, y], i) => {
        const { id, w, h } = sixteen.parts[i]
        return { x, y, id, w, h, copy: 1, rotated: false }
      }),
      waste: [],
    },
  ],
}

export const demonstrations = [
  { job: nine, plan: witness },
  { job: sixteen, plan: manual },
]
