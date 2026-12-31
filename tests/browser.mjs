import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const channel = process.env.GRAINPLAN_BROWSER ?? (process.platform === 'win32' ? 'msedge' : undefined)
const browser = await chromium.launch({ headless: true, channel })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, offline: true })
const page = await context.newPage()
const errors = []
context.on('request', (request) => {
  if (/^https?:/.test(request.url())) errors.push(request.url())
})
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text().slice(0, 200))
})
page.setDefaultTimeout(6000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => button(name).click()
const field = (name) => page.getByLabel(name, { exact: true })
const stats = page.getByTestId('stats')
const sync = async () => {
  await stats.waitFor()
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
}
const snap = async (name) => {
  if (process.env.GRAINPLAN_SHOTS !== '1') return
  await page.mouse.move(0, 0)
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'docs/' + name + '.png' })
}
const file = (name) => pathToFileURL('release/' + name + '.html').href
async function download(locator) {
  const event = page.waitForEvent('download')
  await locator.click()
  const item = await event
  return { name: item.suggestedFilename(), buffer: await readFile(await item.path()) }
}
const upload = async (file) => {
  await click('打开文件')
  await page.locator('input[type=file]').setInputFiles({ ...file, mimeType: 'application/json' })
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await sync()
}
const fits = async () => {
  const overflows = await page.evaluate(() => {
    const items = [
      'header',
      'aside',
      '.tools',
      '.caption',
      '.ribbon',
      'footer',
      'dialog',
      '.content',
      '.part-grid',
      '.player',
    ]
    return [...document.querySelectorAll(items.join(','))]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((e) => e.className || e.tagName)
  })
  assert.deepEqual(overflows, [])
}
let passed = 0
const ok = (msg) => console.log(++passed + ' ✓ ' + msg)
try {
  await mkdir('.local', { recursive: true })
  await page.goto(file('Grainplan'))
  await sync()
  assert.match(await stats.innerText(), /83\.8%/)
  assert.equal(await page.locator('[data-part]').count(), 7)
  await fits()
  await snap('workbench')
  ok('断网直接打开，默认清单、尺寸和利用率')
  await click('EN · Switch to English')
  await sync()
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.equal(await field('Row 1 name').inputValue(), 'Top and bottom')
  assert.match(await stats.innerText(), /Saved 1 sheet\b/)
  await click('Replay')
  await click('Next cut')
  await click('中文 · 切换到中文')
  await sync()
  assert.equal(await field('已完成刀数').inputValue(), '1')
  await click('排版图')
  ok('中英文切换保留逐刀进度并翻译内置样例')
  await click('定位第3行')
  assert.match(await page.locator('.detail').innerText(), /活动层板/)
  assert.equal(await button('第2张原板').getAttribute('aria-pressed'), 'true')
  await click('第1张原板')
  await click('拆件')
  await page.getByRole('slider').fill('40')
  await click('放大')
  assert.ok(await page.getByText('125%', { exact: true }).isVisible())
  await click('适应画布')
  await snap('exploded')
  ok('跨板定位、拆件旋转和缩放复位')
  await click('逐刀回放')
  const stage = field('已完成刀数')
  const total = Number(await stage.getAttribute('max'))
  assert.ok(total > 0)
  for (let i = 0; i < total; i++) {
    assert.ok(
      await page
        .getByTestId('cut-line')
        .evaluate((el) => el.getTotalLength() > 0 && getComputedStyle(el).stroke !== 'none'),
    )
    assert.equal(await stage.inputValue(), String(i))
    if (i === 4) await snap('replay')
    await click('下一步')
  }
  assert.ok(await button('下一步').isDisabled())
  await click('播放')
  await page.waitForFunction(() => document.querySelector('.timeline input')?.value === '1')
  await click('暂停')
  await click('全部步骤 · 切割顺序')
  await page.locator('dialog .option').nth(2).click()
  assert.equal(await stage.inputValue(), '2')
  ok('每步回放、末刀、重播和按刀定位')
  await click('排版图')
  await page.getByRole('button', { name: /^方案对比/ }).click()
  await field('每张价格').fill('188')
  assert.match(await page.locator('dialog').innerText(), /188\.00/)
  await page.locator('.comparison').nth(1).click()
  assert.equal(await page.locator('.thumb').count(), 3)
  await page.getByRole('button', { name: /^方案对比/ }).click()
  await page.locator('.comparison').first().click()
  assert.equal(await page.locator('.thumb').count(), 2)
  await click('余料明细')
  await page.locator('dialog .option').first().click()
  assert.match(await page.locator('.detail').innerText(), /余料/)
  ok('计价、切换两种方案和余料追踪')
  await click('原板试算')
  await page.locator('dialog .trial').filter({ hasText: '总面积最小' }).first().waitFor()
  assert.ok(await page.locator('dialog .trial').filter({ hasText: '1220 × 610' }).isDisabled())
  await page.locator('dialog .trial').filter({ hasText: '2800 × 2070' }).click()
  await sync()
  assert.equal(await field('原板宽').inputValue(), '2800')
  await click('撤销')
  await sync()
  assert.equal(await field('原板宽').inputValue(), '2440')
  ok('不同原板规格独立试算与恢复')
  await field('第1行宽').fill('9999')
  await page.getByRole('alert').waitFor()
  assert.ok(await button('导出方案').isDisabled())
  await page.keyboard.press('Control+z')
  await sync()
  await click('重做')
  await page.getByRole('alert').waitFor()
  await click('撤销')
  await sync()
  await click('添加零件')
  await sync()
  assert.equal(await page.locator('.part').count(), 8)
  await click('移除第8行')
  await sync()
  assert.equal(await page.locator('.part').count(), 7)
  ok('拦截超尺寸、禁用导出、撤销重做和增删')
  await click('导出方案')
  const get = (name) => download(page.locator('dialog button').filter({ hasText: name }))
  const project = await get('项目文件')
  const parts = await get('零件清单')
  const csv = await get('零件坐标')
  const cuts = await get('切割顺序')
  const svg = await get('当前图纸')
  assert.equal(JSON.parse(project.buffer).parts.length, 7)
  assert.equal(csv.buffer.toString().trim().split('\n').length, 17)
  assert.equal(cuts.buffer.toString().trim().split('\n').length, 23)
  assert.match(svg.buffer.toString(), /<svg.*297mm/)
  await click('关闭')
  const pdf = await page.pdf({ preferCSSPageSize: true, path: '.local/check.pdf' })
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 2)
  ok('5 类文件下载并验内容，A4 PDF 每张一页')
  await click('打开文件')
  await field('粘贴清单').fill('名称,宽,高,数量\n非法件,0,10,2')
  await click('导入文本')
  await page.getByRole('alert').waitFor()
  await field('粘贴清单').fill('名称\t宽\t高\t数量\t允许旋转\n<试作>\t800\t400\t3\t否')
  await click('导入文本')
  await sync()
  await page.reload()
  await sync()
  assert.equal(await field('第1行名称').inputValue(), '<试作>')
  await upload(parts)
  assert.equal(await page.locator('.part').count(), 7)
  ok('粘贴 TSV、非法输入、草稿重开、CSV 往返')
  await click('新建与示例')
  await page.locator('dialog button').filter({ hasText: '交错四层' }).click()
  await sync()
  await page.getByRole('button', { name: /^方案对比/ }).click()
  await page.locator('.comparison').filter({ hasText: '手工排版' }).click()
  assert.equal(await page.locator('.thumb').count(), 1)
  await click('逐刀回放')
  assert.equal(await field('已完成刀数').getAttribute('max'), '15')
  await click('下一步')
  await page.getByRole('button', { name: /^修改项目名称/ }).click()
  await field('项目名称').fill('改名不改方案')
  await click('保存名称')
  await sync()
  assert.equal(await field('已完成刀数').inputValue(), '1')
  assert.equal(await page.locator('.thumb').count(), 1)
  ok('独立手工见证可对比和回放，改名不改变方案')
  await page.getByRole('button', { name: /^方案对比/ }).click()
  await click('尝试单板补搜')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await sync()
  assert.match(await stats.innerText(), /单板补搜/)
  assert.equal(await page.locator('.thumb').count(), 1)
  await click('逐刀回放')
  assert.equal(await stage.getAttribute('max'), '15')
  ok('独立于手工排版，补搜将 16 件排入单张并通过回放')
  await upload(project)
  await sync()
  assert.match(await stats.innerText(), /83\.8%/)
  for (const [width, height] of [
    [1280, 720],
    [931, 640],
    [768, 1024],
    [701, 600],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await sync()
    await fits()
    if (width === 390) await snap('mobile')
    await click('逐刀回放')
    await sync()
    await fits()
    const bounds = await page.getByTestId('drawing').boundingBox()
    assert.ok(bounds.height > 100, JSON.stringify(bounds))
    await click('排版图')
    if (width < 931) {
      await click('清单')
      await fits()
      await click('查看排版')
    }
  }
  ok('JSON 往返与 6 个窄屏、桌面尺寸')
  await page.setViewportSize({ width: 1440, height: 900 })
  const twins = {
    title: '同名',
    w: 1000,
    h: 500,
    kerf: 0,
    trim: 0,
    parts: ['p17', 'p29'].map((id) => ({ id, name: '柜门', w: 500, h: 500, qty: 1, rotate: false })),
  }
  await upload({ name: 'twins.json', buffer: Buffer.from(JSON.stringify(twins)) })
  await click('导出方案')
  const twinSVG = await get('当前图纸')
  const twinCSV = await get('零件坐标')
  for (const id of ['A1', 'B1']) {
    assert.ok(twinSVG.buffer.toString().includes('>' + id + ' 柜门<'))
    assert.ok(twinCSV.buffer.toString().includes(',' + id + '\r\n'))
  }
  await click('关闭')
  ok('同名同尺寸件保留图面与导出一致的唯一件号')
  const large = {
    title: '压力',
    w: 2440,
    h: 1220,
    trim: 0,
    kerf: 0,
    parts: [{ id: 'a', name: '整板', w: 2440, h: 1220, qty: 300, rotate: false }],
  }
  await upload({ name: 'large.json', buffer: Buffer.from(JSON.stringify(large)) })
  assert.equal(await page.locator('.thumb').count(), 300)
  await click('第300张原板')
  await click('逐刀回放')
  assert.ok(await button('播放').isDisabled())
  large.parts[0].qty = 11
  await upload({ name: 'eleven.json', buffer: Buffer.from(JSON.stringify(large)) })
  const batchPDF = await page.pdf({ preferCSSPageSize: true })
  assert.equal((batchPDF.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 11)
  ok('300 张整板、零刀及多页打印')
  await click('EN · Switch to English')
  await sync()
  await click('Open file')
  await field('Paste parts list').fill('Name,Width,Height,Quantity\nInvalid,0,40,1')
  await click('Import text')
  await page.getByRole('alert').waitFor()
  assert.match(await page.getByRole('alert').innerText(), /CSV row 2/)
  await field('Paste parts list').fill(await readFile('release/example.en.csv', 'utf8'))
  await click('Import text')
  await sync()
  assert.equal(await field('Row 1 name').inputValue(), 'Side panel')
  await field('Row 1 name').fill('侧板 A')
  await sync()
  await click('中文 · 切换到中文')
  await sync()
  assert.equal(await field('第1行名称').inputValue(), '侧板 A')
  await click('EN · Switch to English')
  await sync()
  await page.reload()
  await sync()
  assert.equal(await field('Row 1 name').inputValue(), '侧板 A')
  await click('Export layout')
  const table = (await get('Parts list')).buffer.toString()
  assert.match(table, /ID,Name,Width\(mm\),Height\(mm\),Quantity,Rotate/)
  assert.match(table, /侧板 A/)
  assert.match((await get('Part coordinates')).buffer.toString(), /Project,Sheet,ID,Name,Copy/)
  assert.match((await get('Cut sequence')).buffer.toString(), /Project,Sheet,Cut,Direction,Axis/)
  assert.match((await get('Current drawing')).buffer.toString(), /Use labeled dimensions/)
  await click('Close')
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await fits()
  }
  await click('中文 · 切换到中文')
  await sync()
  ok('英文导入、校验、草稿、原文、三类 CSV、SVG 与五种窗口宽度')
  await page.goto(file('Benchmark'))
  await click('独立确认')
  await snap('benchmark')
  await page.locator('#extended summary').click()
  assert.match(await page.locator('#extended').innerText(),/2\.27%/)
  await page.locator('#result').selectOption({ label: '省板但多刀' })
  assert.match(await page.locator('#count').innerText(), /11/)
  const record = await download(page.locator('[data-job]').first())
  await page.goto(file('Grainplan'))
  await sync()
  await upload(record)
  assert.equal(await page.locator('.part').count(), JSON.parse(record.buffer).parts.length)
  ok('评测页筛选、下载订单并在工作台复算')
  const key = 'grainplan.draft.v1'
  const canLeave = () =>
    page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  const name = field('第1行名称')
  await name.fill('本页保留')
  await sync()
  assert.equal(await canLeave(), true)
  const other = await context.newPage()
  other.on('pageerror', (error) => errors.push(error.message))
  await other.goto(file('Grainplan'))
  await other.getByTestId('stats').waitFor()
  const otherName = other.getByLabel('第1行名称', { exact: true })
  assert.equal(await otherName.inputValue(), '本页保留')
  await otherName.fill('新草稿')
  await other.locator('.save').filter({ hasText: '已在本机保存' }).waitFor()
  await page.locator('.save').filter({ hasText: '请导出备份' }).waitFor()
  assert.equal(await name.inputValue(), '本页保留')
  assert.equal(await canLeave(), false)
  await name.fill('本页继续编辑')
  await sync()
  assert.match(await page.locator('.save').innerText(), /请导出备份/)
  assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).parts[0].name, key), '新草稿')
  await other.close()
  ok('其他标签页写入后立即提示备份，保留两份清单，关闭未保存页面前提醒')
  await page.evaluate((k) => localStorage.setItem(k, '{broken'), key)
  page.once('dialog', (dialog) => dialog.accept())
  await page.reload()
  await sync()
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), '{broken')
  assert.match(await page.locator('.save').innerText(), /请导出备份/)
  assert.equal(await canLeave(), true)
  await field('第1行宽').fill('9999')
  assert.equal(await canLeave(), false)
  ok('损坏的草稿保留原文，示例不会覆盖原文件')
  assert.deepEqual(errors, [])
  ok('无页面报错或外部网络请求')
} catch (e) {
  await page.screenshot({ path: '.local/failed.png' }).catch(() => {})
  console.error(errors)
  throw e
} finally {
  await browser.close()
}
