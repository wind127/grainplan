import assert from 'node:assert/strict'
import test from 'node:test'
import { cutsCSV, parseJob, partsCSV, planCSV, readCSV, sheetSVG } from '../src/io'
import { getLanguage, setLanguage } from '../src/language'
import { afterCuts, instruction } from '../src/metrics'
import type { Job, Part, Plan } from '../src/types'

const p: Part = { id: 'p1', name: '侧板', w: 300, h: 500, qty: 1, rotate: true }
const job: Job = { title: '书柜', w: 600, h: 311, kerf: 3, trim: 5, parts: [p] }
const plan: Plan = { sheets: [{
  cuts: [
    { x: 5, y: 5, w: 590, h: 301, axis: 'x', at: 505 },
    { x: 5, y: 5, w: 500, h: 301, axis: 'y', at: 305 }
  ],
  pieces: [{ id: p.id, x: 5, y: 5, w: 500, h: 300, copy: 1, rotated: true }],
  waste: [{ x: 508, y: 5, w: 87, h: 301 }]
}] }

test('项目仅复制已校验字段，去除名称两端空白', () => {
  const input = { ...job, title: ' 书柜 ', other: 'ignore', parts: [{ ...p, name: '侧板 ', x: 'ignore' }] }
  const parsed = parseJob(input)
  assert.deepEqual(parsed, job)
  assert.notEqual(parsed.parts[0], input.parts[0])
  assert.equal(input.parts[0].name, '侧板 ')
})

test('修边后恰好放得下、仅旋转可行、方向锁定和超限', () => {
  assert.deepEqual(parseJob(job), job)
  assert.throws(() => parseJob({ ...job, parts: [{ ...p, rotate: false }] }), /第 1 行.*旋转/)
  assert.throws(() => parseJob({ ...job, h: 309 }), /590 × 299/)
  assert.throws(() => parseJob({ ...job, trim: 156 }), /修边/)
  assert.doesNotThrow(() => parseJob({ ...job, w: 510, h: 310, kerf: 20 }))
  assert.doesNotThrow(() => parseJob({ ...job, w: 300, h: 500, trim: 0, kerf: 0 }))
})

test('项目边界拒绝类型混淆、隐藏控制符、不合法尺寸和重复编号', () => {
  for (const v of [null, [], 'foo', NaN, 42, {}, { w: 10 }]) assert.throws(() => parseJob(v))
  for (const bad of [
    { w: '600' }, { h: 20001 }, { h: Infinity }, { kerf: NaN }, { kerf: 21 }, { trim: -1 },
    { title: ' ' }, { title: '字'.repeat(65) }, { title: 'x\u202Ey' }, { title: '\u200d' },
    { parts: [] }, { parts: new Array(1) }, { parts: [p, p] }, { parts: Array(61).fill(p) },
    { parts: [{ ...p, qty: 300 }, { ...p, id: 'p2' }] }
  ]) assert.throws(() => parseJob({ ...job, ...bad }), JSON.stringify(bad))
  for (const bad of [
    { id: '' }, { id: '=SUM' }, { id: '<abc>' }, { id: 'x'.repeat(65) },
    { w: 0 }, { h: 310.1 }, { qty: -1 }, { qty: '1' }, { qty: 301 }, { rotate: 1 },
    { name: '\ud800' }, { name: 'a\u0000b' }, { name: 'a\nb' }, { name: '字'.repeat(33) }
  ]) assert.throws(() => parseJob({ ...job, parts: [{ ...p, ...bad }] }), /第 1 行/)
  assert.doesNotThrow(() => parseJob({ ...job, title: '字'.repeat(64), parts: [{ ...p, name: '木'.repeat(32), qty: 300 }] }))
})

test('表头可重排，中英别名、长度宽度、BOM 和 TSV 均可识别', () => {
  const row = '\ufeff\r\n编号,数量,宽（mm）,高(mm),名称,允许旋转\r\np1,1,300,500,侧板,是\r\n'
  assert.deepEqual(readCSV(row), [p])
  assert.deepEqual(readCSV('name\tW\tH\tqty\tRotate\n侧板\t300\t500\t1\tTRUE'), [p])
  assert.deepEqual(readCSV('名称,长,宽,件数\n侧板,300,500,1'), [{ ...p, rotate: false }])
  assert.deepEqual(readCSV('长度,高度,零件名称,数量,可旋转\n300,500,侧板,1,允许'), [p])
  assert.deepEqual(readCSV('name,width,height,qty,rotate\n侧板,300,500,1,'), [{ ...p, rotate: false }])
})

test('CSV 预留显式编号，引用字段中的逗号和双引号不影响列数', () => {
  const input = 'id,name,w,h,qty,rotate\r,"a,b""c",2,3,4,y\rp1,侧板,300,500,1,1'
  assert.deepEqual(readCSV(input), [{ ...p, id: 'p2', name: 'a,b"c', w: 2, h: 3, qty: 4 }, p])
})

test('CSV 中拒绝不完整或歧义数据，并定位原文件物理行号', () => {
  const header = 'name,w,h,qty,rotate\n'
  for (const invalid of [
    '', '  \n', header, header.repeat(2), 'name,width,w,qty\na,1,1,1',
    'name,w,h,x\na,1,1,1', 'name,w,h\na,1,1', 'x'.repeat(262145),
    'name,l,length,h,qty\na,1,1,1,1', 'name,l,w,h,qty\na,1,1,1,1',
    'name,w,h,qty,id\na,1,1,1,b\nb,1,1,1,b'
  ]) assert.throws(() => readCSV(invalid))
  for (const invalid of [
    '未闭合",1,1,1,y', '"未闭合,1,1,1,y', '"a"b,1,1,1,y', '"a\nb",1,1,1,y',
    'a,1,1,y', 'a,2,2,2,y,3', 'a,2,2,2,y,3,4', 'a,2,2,2,maybe',
    'a,-1,1,1,y', 'a,1e3,1,1,1', 'a,1,1,1.5,y', 'a,,1,1,y', 'a,1,1,301,y', ',1,1,1,y'
  ]) assert.throws(() => readCSV(header + '\n' + invalid), /第 3 行/)
})

test('清单往返保留公式前缀、单引号、逗号、双引号和 Unicode', () => {
  const names = ['=1+1', '+cmd', '-1', '@A', '＝A', '＋A', '－A', '＠A', '\u200b=abc', "'=x", "''=foo", "'木", 'A,B"C', '柜门🪵']
  const parts = names.map((name, i) => ({ ...p, id: 'P-' + i, name }))
  const csv = partsCSV(parts)
  assert.deepEqual(readCSV(csv), parts)
  assert.ok(csv.startsWith('\ufeff编号,'))
  assert.ok(csv.endsWith('\r\n'))
  names.slice(0, 12).forEach((name, i) => assert.ok(csv.includes('P-' + i + ",'" + name + ',')))
})

test('输出坐标按放置方向，刀序含绝对和相对位置，末刀损耗在块边界截断', () => {
  const project = { ...job, title: '=1+1', parts: [{ ...p, name: '@A' }] }
  assert.equal(planCSV(project, plan).split('\r\n')[1], "'=1+1,1,p1,'@A,1,5,5,500,300,是,A1")
  const cuts = cutsCSV(project, plan).split('\r\n')
  assert.equal(cuts[1], "'=1+1,1,1,竖切,x,505,500,5,5,590,301,3,3")
  assert.equal(cuts[2], "'=1+1,1,2,横切,y,305,300,5,5,500,301,3,1")
})

test('独立 SVG 文本转义，包含纸张、零件尺寸、坐标和板号', () => {
  const project = { ...job, title: '</title><script>x</script>', parts: [{ ...p, name: '<&"\'' }] }
  const svg = sheetSVG(project, plan, 0)
  assert.match(svg, /width="297mm" height="210mm"/)
  assert.match(svg, /500 × 300 mm · X 5, Y 5/)
  assert.match(svg, /第 1 张/)
  assert.match(svg, /&lt;script&gt;/)
  assert.match(svg, /&lt;&amp;&quot;&apos;/)
  assert.doesNotMatch(svg, /<script|<image|<foreignObject| href=|NaN|Infinity|undefined/)
  for (const index of [1, -1, NaN, 0.2]) assert.throws(() => sheetSVG(job, plan, index), /板号/)
})

test('极细板材仍保留零件元数据，省略无法辨读的印刷文字并提示', () => {
  const project = { ...job, w: 20000, h: 1, kerf: 0, trim: 0, parts: [{ ...p, w: 20000, h: 1 }] }
  const sheet = { pieces: [{ id: 'p1', x: 0, y: 0, w: 20000, h: 1, copy: 1, rotated: false }], cuts: [], waste: [] }
  const svg = sheetSVG(project, { sheets: [sheet] }, 0)
  assert.match(svg, /1 件过小/)
  assert.match(svg, /侧板 #1 · 20000 × 1 mm/)
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/)
})

test('中英清单互读，切换时保留原文、编号、旋转许可和公式防护', () => {
  const parts = [p, { ...p, id: 'p2', name: '=木,"A"', rotate: false }]
  const zh = partsCSV(parts)
  assert.equal(getLanguage(), 'zh')
  setLanguage('en')
  let en: string
  try {
    en = partsCSV(parts)
    assert.equal(en.split('\r\n')[0], '\ufeffID,Name,Width(mm),Height(mm),Quantity,Rotate')
    assert.equal(en.split('\r\n')[1], 'p1,侧板,300,500,1,Yes')
    assert.equal(en.split('\r\n')[2], `p2,"'=木,""A""",300,500,1,No`)
    assert.deepEqual(readCSV(zh), parts)
    assert.deepEqual(readCSV(en), parts)
    assert.deepEqual(parseJob(job), job)
  } finally {
    setLanguage('zh')
  }
  assert.deepEqual(readCSV(en), parts)
  assert.equal(partsCSV(parts), zh)
})

test('英文坐标、旋转、逐刀回放和损耗与中文计算一致', () => {
  const [vertical, horizontal] = plan.sheets[0].cuts
  const before = afterCuts(job, [vertical, horizontal], 2)
  setLanguage('en')
  try {
    assert.deepEqual(afterCuts(job, [vertical, horizontal], 2), before)
    assert.deepEqual(instruction(vertical), { direction: 'Vertical', edge: 'left', distance: 500 })
    assert.deepEqual(instruction(horizontal), { direction: 'Horizontal', edge: 'top', distance: 300 })
    assert.throws(() => afterCuts(job, [horizontal], 1), /Cannot find the block/)
    const positions = planCSV(job, plan).split('\r\n')
    assert.match(positions[0], /^\ufeffProject,Sheet,ID,Name,Copy,.*Rotated 90°,Drawing ID$/)
    assert.equal(positions[1], '书柜,1,p1,侧板,1,5,5,500,300,Yes,A1')
    const cuts = cutsCSV(job, plan).split('\r\n')
    assert.match(cuts[0], /^\ufeffProject,Sheet,Cut,Direction,Axis,/)
    assert.equal(cuts[1], '书柜,1,1,Vertical,x,505,500,5,5,590,301,3,3')
    assert.equal(cuts[2], '书柜,1,2,Horizontal,y,305,300,5,5,500,301,3,1')
    const svg = sheetSVG(job, plan, 0)
    assert.match(svg, /书柜 · Sheet 1/)
    assert.match(svg, /A1 · 侧板 #1 · 500 × 300 mm · X 5, Y 5 · Rotated 90°/)
    assert.match(svg, /A1 R 侧板/)
    assert.match(svg, /1 piece  \/  2 cuts \(excluding trim\)/)
    assert.match(svg, /Do not scale the drawing/)
    assert.match(svg, /R = rotated 90°/)
    const small = sheetSVG({ ...job, w: 20000, h: 20000 }, plan, 0)
    assert.match(small, /1 piece too small to label\. See the coordinates CSV\./)
    assert.throws(() => sheetSVG(job, plan, -1), /selected sheet/)
  } finally {
    setLanguage('zh')
  }
  assert.deepEqual(instruction(vertical), { direction: '竖切', edge: '左', distance: 500 })
  assert.match(sheetSVG(job, plan, 0), /按标注尺寸复核，请勿量图取数/)
})

test('英文校验提示保留物理行号、列名和可旋转提示', () => {
  const header = '名称,宽,高,数量,允许旋转\n\n'
  setLanguage('en')
  try {
    assert.throws(() => readCSV(header + '侧板,0,1,1,否'), /CSV row 3: Width must be an integer from 1 to 20000/)
    assert.throws(() => readCSV(header + 'a,1,1,1,maybe'), /CSV row 3: Enter Yes or No for Rotate/)
    assert.throws(() => readCSV(header + '"abc'), /CSV row 3: Missing closing quote/)
    assert.throws(() => readCSV('name,w,h,units\na,1,1,1'), /Unknown header in column 4/)
    assert.throws(() => parseJob({ ...job, kerf: -1 }), /Kerf must be an integer from 0 to 20/)
    assert.throws(() => parseJob({ ...job, parts: [p, p] }), /Part row 2: Duplicate ID/)
    assert.throws(() => parseJob({ ...job, parts: [{ ...p, rotate: false }] }), /Part row 1.*590 × 301 mm.*Allow rotation/)
    assert.throws(() => parseJob({ ...job, h: 309 }), /590 × 299 mm.*Adjust the part/)
  } finally {
    setLanguage('zh')
  }
})

// Optional, independent browser pass. A parsed SVG can still print labels outside a part.
const channel = process.env.GRAINPLAN_SVG_BROWSER
if (channel) test('真实字体下，SVG 标签不越出件框或纸张安全区', async () => {
  const { chromium } = await import('playwright')
  const { baseline } = await import('../src/solver')
  const browser = await chromium.launch({ channel, headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 850 } })
    let seed = 123
    const rng = (n: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed % n
    }
    const drawings: string[] = []
    const names = ['木'.repeat(32), '🪵'.repeat(18), 'W'.repeat(32), 'a=<title>&"']
    for (let i = 0; i < 40; i++) {
      const w = 1 + rng(20000)
      const h = 1 + rng(20000)
      const parts = Array.from({ length: 5 + rng(35) }, (_, k) => ({
        id: 'a' + k, name: names[rng(4)], w: 1 + rng(Math.max(1, w >> 1)),
        h: 1 + rng(Math.max(1, h >> 1)), qty: 1, rotate: true
      }))
      const j = parseJob({ title: '中文<>测试&'.repeat(8), w, h, kerf: 3, trim: 0, parts })
      const result = baseline(j)
      for (const language of ['zh', 'en'] as const) {
        setLanguage(language)
        result.sheets.forEach((_, k) => drawings.push(sheetSVG(j, result, k)))
      }
    }
    const stats = await page.evaluate(async files => {
      let pieces = 0
      let labels = 0
      const issues: string[] = []
      for (const source of files) {
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        if (doc.querySelector('parsererror')) throw new Error('无效的 SVG 文件')
        document.body.replaceChildren(doc.documentElement)
        await document.fonts.ready
        const svg = document.querySelector('svg')!
        const bounds = svg.getBoundingClientRect()
        for (const group of svg.querySelectorAll(':scope > g:has(title)')) {
          pieces++
          const box = group.querySelector('rect')!.getBoundingClientRect()
          for (const text of group.querySelectorAll('text')) {
            labels++
            const r = text.getBoundingClientRect()
            if (r.x < box.x - 1 || r.y < box.y - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1) {
              issues.push('越出件框 ' + text.textContent)
            }
          }
        }
        for (const text of svg.querySelectorAll('text')) {
          const r = text.getBoundingClientRect()
          if (r.x < bounds.x + 24 || r.y < bounds.y + 24 || r.right > bounds.right - 24 || r.bottom > bounds.bottom - 24) {
            issues.push('越出纸张安全区 ' + text.textContent)
          }
        }
      }
      return { files: files.length, pieces, labels, issues }
    }, drawings)
    console.log(stats)
    assert.ok(stats.pieces > 500 && stats.labels > 500)
    assert.deepEqual(stats.issues, [])
  } finally {
    setLanguage('zh')
    await browser.close()
  }
})
