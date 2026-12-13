import { code } from './metrics'
import type { Job, Part, Placement, Plan, Rect } from './types'

function fail(message: string): never {
  throw new Error(message)
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(label + '必须是对象')
  return value as Record<string, unknown>
}

function integer(value: unknown, label: string, min = 1, max = 20000): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(label + '必须是 ' + min + ' 到 ' + max + ' 的整数')
  }
  return value
}

function nameOf(value: unknown, label: string, limit: number): string {
  if (typeof value !== 'string') fail(label + '必须是文字')
  const s = value.trim()
  // Do not carry cell boundaries, malformed Unicode or bidi overrides into exports.
  if (!s || [...s].length > limit || !s.replace(/\p{Cf}|\s/gu, '')) {
    fail(label + '需填写 1 到 ' + limit + ' 个字符')
  }
  if (/[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029\ufffe\uffff\ufffd]/u.test(s)) {
    fail(label + '含控制符或乱码，请检查文件是否为 UTF-8')
  }
  return s
}

function validateParts(values: unknown, labels?: string[]): Part[] {
  if (!Array.isArray(values) || values.length < 1 || values.length > 60) fail('请填写 1 到 60 行零件')
  const ids = new Set<string>()
  let count = 0
  return Array.from(values, (value, index) => {
    const prefix = labels?.[index] ?? '零件第 ' + (index + 1) + ' 行的'
    const { id, name, w, h, qty, rotate } = record(value, prefix + '内容')
    if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id)) {
      fail(prefix + '编号需以字母或数字开头，仅包含字母、数字、短横线和下划线，最多 64 位')
    }
    if (ids.has(id)) fail(prefix + '编号重复')
    ids.add(id)
    const quantity = integer(qty, prefix + '数量', 1, 300)
    count += quantity
    if (count > 300) fail(prefix + '数量使总件数超过了 300')
    if (typeof rotate !== 'boolean') fail(prefix + '允许旋转必须为布尔值')
    return {
      id, name: nameOf(name, prefix + '名称', 32),
      w: integer(w, prefix + '宽度'), h: integer(h, prefix + '高度'),
      qty: quantity, rotate
    }
  })
}

/** Only validated fields are copied into the application's model. */
export function parseJob(input: unknown): Job {
  const job = record(input, '项目')
  const title = nameOf(job.title, '项目名称', 64)
  const w = integer(job.w, '原板宽度')
  const h = integer(job.h, '原板高度')
  const kerf = integer(job.kerf, '锯缝', 0, 20)
  const trim = integer(job.trim, '单边修边', 0, 200)
  const width = w - 2 * trim
  const height = h - 2 * trim
  if (Math.min(width, height) < 1) fail('修边后没有可用面积，请减小单边修边')
  const parts = validateParts(job.parts)
  parts.forEach((part, i) => {
    if (part.w <= width && part.h <= height) return
    const fitsTurned = part.h <= width && part.w <= height
    if (part.rotate && fitsTurned) return
    const hint = fitsTurned ? '可允许此件旋转，或换用更大原板' : '请调整尺寸或原板规格'
    fail('零件第 ' + (i + 1) + ' 行超出可用板面 ' + width + ' × ' + height + ' mm，' + hint)
  })
  return { title, w, h, kerf, trim, parts }
}

type Row = { line: number; cells: string[] }

// Parse in one pass. A comma in a quoted name or a blank line must not shift a field.
function rowsOf(text: string): Row[] {
  if (typeof text !== 'string' || text.length > 262144) fail('清单必须是 256 Ki 字符以内的文本')
  const source = text.replace(/^\ufeff/, '')
  const first = source.split(/\r\n?|\n/).find(line => line.trim())
  if (!first) fail('清单为空，请先填写表头和零件')
  const separator = first.includes('\t') ? '\t' : ','
  const rows: Row[] = []
  let cells: string[] = []
  let field = ''
  let quote = false
  let closed = false
  let line = 1
  let start = 1
  for (let i = 0; i <= source.length; i++) {
    const c = source[i]
    if (quote) {
      if (c === undefined) fail('清单第 ' + start + ' 行引号未闭合')
      if (c === '"') {
        if (source[i + 1] === '"') { field += '"'; i++ }
        else { quote = false; closed = true }
      } else {
        if (c === '\r' || c === '\n') fail('清单第 ' + start + ' 行的字段内不能换行')
        field += c
      }
    } else if (c === separator || c === '\n' || c === '\r' || c === undefined) {
      cells.push(field.trim())
      field = ''
      closed = false
      if (cells.length > 6) fail('清单第 ' + start + ' 行超过 6 列，请检查分隔符和引号')
      if (c === separator) continue
      if (cells.some(Boolean)) rows.push({ line: start, cells })
      if (rows.length > 61) fail('清单最多支持 60 行零件')
      if (c === '\r' && source[i + 1] === '\n') i++
      cells = []
      start = ++line
    } else if (closed) {
      if (!/\s/.test(c)) fail('清单第 ' + start + ' 行引号后有多余字符')
    } else if (c === '"') {
      if (field.trim()) fail('清单第 ' + start + ' 行的引号应写成双引号对')
      field = ''
      quote = true
    } else field += c
  }
  return rows
}

const headers = {
  id: ['id', '编号', '零件编号'],
  name: ['name', 'part', '名称', '零件', '零件名称', '部件名称'],
  w: ['w', 'width', '宽', '宽度', '横向'],
  h: ['h', 'height', '高', '高度', '纵向'],
  length: ['l', 'length', '长', '长度'],
  qty: ['qty', 'quantity', 'count', '数量', '件数'],
  rotate: ['rotate', 'rotation', '旋转', '可旋转', '允许旋转', '可转']
}

function columnOf(value: string, i: number) {
  const key = value.normalize('NFKC').toLowerCase().replace(/\s/g, '').replace(/(?:\((?:mm|毫米)\)|mm|毫米)$/, '')
  return Object.keys(headers).find(k => headers[k as keyof typeof headers].includes(key))
    ?? fail('清单表头第 ' + (i + 1) + ' 列无法识别，请按「名称,宽,高,数量,允许旋转」填写')
}

// Excel and similar programs may execute formulas even in quoted cells.
// Doubling a leading apostrophe keeps apostrophe-prefixed names reversible too.
const formulaPrefix = /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u

function unprotect(text: string) {
  return text.startsWith("'") && (text[1] === "'" || formulaPrefix.test(text.slice(1))) ? text.slice(1) : text
}

export function readCSV(text: string): Part[] {
  const [heading, ...rows] = rowsOf(text)
  if (!heading || !rows.length) fail('清单需要一行表头和至少一行零件')
  const cols = heading.cells.map(columnOf)
  if (new Set(cols).size !== cols.length) fail('清单表头出现重复列')
  if (cols.includes('length')) {
    // A length/width pair conventionally specifies horizontal, then vertical.
    if (cols.includes('h') && cols.includes('w')) fail('清单表头同时存在长、宽、高，请只保留两个尺寸')
    if (cols.includes('w')) cols[cols.indexOf('w')] = 'h'
    cols[cols.indexOf('length')] = 'w'
  }
  if (['name', 'w', 'h', 'qty'].some(key => !cols.includes(key))) fail('清单必须包含名称、宽、高和数量四列')
  const used = new Set(rows.map(row => row.cells[cols.indexOf('id')]))
  let serial = 1
  const values = rows.map(({ line, cells }) => {
    if (cells.length !== cols.length) fail('清单第 ' + line + ' 行列数与表头不一致')
    const get = (key: string) => cells[cols.indexOf(key)] ?? ''
    const num = (key: string) => /^\d+$/.test(get(key)) ? Number(get(key)) : NaN
    const flag = get('rotate').toLowerCase()
    const rotate = ['1', 'true', 'yes', 'y', '是', '可', '允许'].includes(flag)
    if (!rotate && !['', '0', 'false', 'no', 'n', '否', '不可', '禁止'].includes(flag)) {
      fail('清单第 ' + line + ' 行的允许旋转请填「是」或「否」')
    }
    let id = get('id')
    if (!id) {
      while (used.has('p' + serial)) serial++
      id = 'p' + serial++
    }
    return { id, name: unprotect(get('name')), w: num('w'), h: num('h'), qty: num('qty'), rotate }
  })
  return validateParts(values, rows.map(row => '清单第 ' + row.line + ' 行的'))
}

function cell(value: string | number) {
  let text = String(value)
  if (formulaPrefix.test(text) || text.startsWith("'")) text = "'" + text
  return /[",;\r\n\t]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

function csv(rows: (string | number)[][]) {
  return '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function partsCSV(parts: Part[]): string {
  return csv([
    ['编号', '名称', '宽(mm)', '高(mm)', '数量', '允许旋转'],
    ...validateParts(parts).map(p => [p.id, p.name, p.w, p.h, p.qty, p.rotate ? '是' : '否'])
  ])
}

export function planCSV(job: Job, plan: Plan): string {
  const names = new Map(job.parts.map(p => [p.id, p.name]))
  return csv([
    ['项目', '板号', '编号', '名称', '件号', '左X(mm)', '上Y(mm)', '排版宽(mm)', '排版高(mm)', '已旋转90度', '图纸件号'],
    ...plan.sheets.flatMap((sheet, i) => sheet.pieces.map(p =>
      [job.title, i + 1, p.id, names.get(p.id) ?? p.id, p.copy, p.x, p.y, p.w, p.h, p.rotated ? '是' : '否', code(job.parts.findIndex(row => row.id === p.id)) + p.copy]
    ))
  ])
}

export function cutsCSV(job: Job, plan: Plan): string {
  return csv([
    ['项目', '板号', '刀序', '方向', '轴', '原板绝对位置(mm)', '相对块左或上边(mm)',
      '块左X(mm)', '块上Y(mm)', '块宽(mm)', '块高(mm)', '锯缝(mm)', '实际损耗宽(mm)'],
    ...plan.sheets.flatMap((sheet, i) => sheet.cuts.map((cut, j) => {
      const x = cut.axis === 'x'
      const relative = cut.at - (x ? cut.x : cut.y)
      const loss = Math.min(job.kerf, (x ? cut.w : cut.h) - relative)
      return [job.title, i + 1, j + 1, x ? '竖切' : '横切', cut.axis, cut.at, relative,
        cut.x, cut.y, cut.w, cut.h, job.kerf, loss]
    }))
  ])
}

const ink = '#123e35'
const grey = '#54736b'
const n = (v: number) => {
  if (!Number.isFinite(v)) fail('图纸中存在无效坐标')
  return String(+v.toFixed(4))
}

function escapeXML(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function shorten(value: string, limit: number) {
  // Some emoji fonts are around 1.5 em wide; counting code points overflows narrow pieces.
  let used = 0
  let prefix = ''
  for (const char of value) {
    used += /[\p{Extended_Pictographic}\p{Emoji_Presentation}]/u.test(char) ? 1.7 : 1
    if (used > limit) return prefix + '…'
    if (used <= limit - 1) prefix += char
  }
  return value
}

function textAt(
  x: number, y: number, size: number, text: string,
  anchor: 'start' | 'middle' | 'end' = 'middle', fill = ink, weight = 400
) {
  return `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${n(size)}" fill="${fill}" font-weight="${weight}">${escapeXML(text)}</text>`
}

function dimension(x: number, y: number, length: number, mm: number, vertical = false) {
  const end = n(length)
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${vertical ? -90 : 0})">
    <path d="M0 -5v14 M0 0H${end} M${end} -5v14" stroke="${grey}" fill="none"/>
    ${textAt(length / 2, -6, 15, String(mm), 'middle', grey)}
  </g>`
}

// Leave sub-legible parts numbered only in the CSV instead of obscuring their edges.
function pieceLabel(p: Placement, name: string, box: Rect, tag: string): string {
  const turned = box.h > box.w
  const width = Math.max(box.w, box.h) - 8
  const height = Math.min(box.w, box.h) - 6
  const dims = p.w + ' × ' + p.h
  const size = Math.min(17, height / 1.28, width / (dims.length * 0.64))
  if (size < 11.5) return ''
  let label = textAt(0, 0.35 * size, size, dims, 'middle', ink, 500)
  const suffix = tag + (p.rotated ? ' 转' : '') + ' '
  const capacity = Math.floor(width / size - suffix.length)
  if (capacity >= 2 && height >= 2.7 * size) {
    label = textAt(0, -0.31 * size, size, suffix + shorten(name, capacity), 'middle', ink, 600)
      + textAt(0, 1.02 * size, size * 0.9, dims, 'middle', grey)
  }
  return `<g transform="translate(${n(box.x + box.w / 2)} ${n(box.y + box.h / 2)}) rotate(${turned ? -90 : 0})">${label}</g>`
}

/** A4 landscape, 4 user units per millimetre on paper. Scale is for reference only. */
export function sheetSVG(job: Job, plan: Plan, index: number): string {
  const sheet = plan.sheets[index]
  if (!sheet || !Number.isInteger(index)) fail('所选板号不存在')
  const names = new Map(job.parts.map(part => [part.id, part.name]))
  const scale = Math.min(1030 / job.w, 554 / job.h)
  const w = scale * job.w
  const h = scale * job.h
  const x = 620 - w / 2
  const y = 448 - h / 2
  const project = (r: Rect): Rect => ({
    x: x + r.x * scale, y: y + r.y * scale, w: r.w * scale, h: r.h * scale
  })
  const rect = (r: Rect, fill: string, stroke: number) =>
    `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" fill="${fill}" stroke="${ink}" stroke-width="${n(stroke)}"/>`
  const title = job.title + ' · 第 ' + (index + 1) + ' 张'
  const material = `原板  ${job.w} × ${job.h}     单边修边  ${job.trim}     锯缝  ${job.kerf}     单位  mm`
  const counts = `${sheet.pieces.length} 件  /  ${sheet.cuts.length} 刀（不含修边）`
  const hatch = 'waste-' + index
  let hidden = 0
  const pieces = sheet.pieces.map(p => {
    const box = project(p)
    const name = names.get(p.id) ?? p.id
    const tag = code(job.parts.findIndex(row => row.id === p.id)) + p.copy
    const desc = `${tag} · ${name} #${p.copy} · ${p.w} × ${p.h} mm · X ${p.x}, Y ${p.y}${p.rotated ? ' · 已旋转' : ''}`
    const label = pieceLabel(p, name, box, tag)
    if (!label) hidden++
    return `<g><title>${escapeXML(desc)}</title>${rect(box, 'white', 1)}${label}</g>`
  })
  const warning = hidden ? `${hidden} 件过小，尺寸请查坐标表` : '按标注尺寸复核，请勿量图取数'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1188 840" role="img" font-family="Arial, Microsoft YaHei, PingFang SC, sans-serif">
  <title>${escapeXML(title)}</title>
  <desc>${escapeXML(material + '。' + counts + '。' + warning)}</desc>
  <defs><pattern id="${hatch}" width="8" height="8" patternUnits="userSpaceOnUse">
    <rect width="8" height="8" fill="white"/>
    <path d="M0 8L8 0" stroke="#9eb5ac" stroke-width="1.3"/>
  </pattern></defs>
  <rect width="1188" height="840" fill="white"/>
  ${textAt(46, 63, 26, shorten(job.title, 30), 'start', ink, 700)}
  ${textAt(1142, 63, 20, `寸木     ${index + 1} / ${plan.sheets.length}`, 'end', ink, 600)}
  ${textAt(46, 94, 16, material, 'start', grey)}
  ${textAt(1142, 94, 16, counts, 'end', grey)}
  <path d="M46 112H1142 M46 755H1142" stroke="${ink}" fill="none"/>
  ${dimension(x, y - 23, w, job.w)}
  ${dimension(x - 23, y + h, h, job.h, true)}
  ${rect({ x, y, w, h }, '#d3dfdb', 1.4)}
  ${sheet.waste.map(r => rect(project(r), 'url(#' + hatch + ')', 0.6)).join('\n  ')}
  ${pieces.join('\n  ')}
  ${rect({ x: 46, y: 775, w: 28, h: 17 }, 'url(#' + hatch + ')', 0.6)}
  ${textAt(84, 789, 15, '余料', 'start', grey)}
  ${rect({ x: 153, y: 775, w: 28, h: 17 }, '#d3dfdb', 0.6)}
  ${textAt(191, 789, 15, '修边与锯缝', 'start', grey)}
  ${textAt(322, 789, 15, '排版宽 × 高，转表示已旋转 90°', 'start', grey)}
  ${textAt(1142, 789, 15, warning, 'end', ink, 500)}
</svg>`
}
