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
export const samples = [
  sample('白蜡木餐边柜', [
    ['顶底板', 1540, 410, 2, false],
    ['侧板', 780, 410, 2, false],
    ['活动层板', 742, 380, 4, true],
    ['柜门', 740, 367, 4, false],
    ['中隔板', 780, 380, 1, true],
    ['抽屉面', 742, 260, 2, true],
    ['踢脚板', 1504, 125, 1, false],
  ]),
  sample(
    '窗边矮书架',
    [
      ['侧板', 840, 300, 2, false],
      ['层板', 960, 300, 3, false],
      ['竖隔板', 390, 285, 2, true],
      ['背条', 960, 80, 2, true],
    ],
    2400,
    1200,
    4,
    8,
  ),
  sample(
    '工作室收纳盒',
    [
      ['侧片', 320, 195, 12, true],
      ['前后片', 216, 195, 12, false],
      ['底片', 320, 240, 6, true],
      ['内衬', 285, 198, 6, true],
    ],
    1220,
    900,
    3,
    0,
  ),
  sample(
    '锁向与旋转练习',
    [
      ['面板', 740, 435, 1, false],
      ['挡板', 430, 440, 1, true],
      ['小隔板', 375, 205, 3, true],
    ],
    1200,
    680,
    4,
    5,
  ),
]
export const blank = sample('新建项目', [['零件 1', 600, 300, 1, false]])
