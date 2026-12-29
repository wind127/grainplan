import { tr } from './language'
import type { Job } from './types'

function sample(
  title: string,
  rows: [string, number, number, number, boolean][],
  w = 2440,
  h = 1220,
  kerf = 3,
  trim = 5,
): Job {
  return {
    title,
    w,
    h,
    kerf,
    trim,
    parts: rows.map(([name, w, h, qty, rotate], i) => ({
      id: String.fromCharCode(65 + i),
      name,
      w,
      h,
      qty,
      rotate,
    })),
  }
}
const builtIn = new WeakMap<Job, number>()

export const sampleJobs = () =>
  [
    sample(tr('白蜡木餐边柜', 'Ash sideboard'), [
      [tr('顶底板', 'Top and bottom'), 1540, 410, 2, false],
      [tr('侧板', 'Side'), 780, 410, 2, false],
      [tr('活动层板', 'Adjustable shelf'), 742, 380, 4, true],
      [tr('柜门', 'Door'), 740, 367, 4, false],
      [tr('中隔板', 'Divider'), 780, 380, 1, true],
      [tr('抽屉面', 'Drawer front'), 742, 260, 2, true],
      [tr('踢脚板', 'Toe kick'), 1504, 125, 1, false],
    ]),
    sample(
      tr('窗边矮书架', 'Window bookshelf'),
      [
        [tr('侧板', 'Side'), 840, 300, 2, false],
        [tr('层板', 'Shelf'), 960, 300, 3, false],
        [tr('竖隔板', 'Divider'), 390, 285, 2, true],
        [tr('背条', 'Back rail'), 960, 80, 2, true],
      ],
      2400,
      1200,
      4,
      8,
    ),
    sample(
      tr('工作室收纳盒', 'Studio storage boxes'),
      [
        [tr('侧片', 'Side'), 320, 195, 12, true],
        [tr('前后片', 'Front and back'), 216, 195, 12, false],
        [tr('底片', 'Base'), 320, 240, 6, true],
        [tr('内衬', 'Liner'), 285, 198, 6, true],
      ],
      1220,
      900,
      3,
      0,
    ),
    sample(
      tr('锁向与旋转练习', 'Grain and rotation'),
      [
        [tr('面板', 'Panel'), 740, 435, 1, false],
        [tr('挡板', 'Stop'), 430, 440, 1, true],
        [tr('小隔板', 'Small divider'), 375, 205, 3, true],
      ],
      1200,
      680,
      4,
      5,
    ),
  ].map((job, index) => {
    builtIn.set(job, index)
    return job
  })

// Only pristine built-in examples change names. Edits and imports create
// distinct objects, even if the user supplies a name identical to a sample.
export function localizedExample(job: Job) {
  const index = builtIn.get(job)
  return index === undefined ? job : sampleJobs()[index]
}

export const newJob = () =>
  sample(tr('新建项目', 'New project'), [[tr('零件 1', 'Part 1'), 600, 300, 1, false]])

// Reference fixtures keep their original names for benchmarks and existing imports.
export const samples = sampleJobs()
export const blank = newJob()
