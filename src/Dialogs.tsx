import { tr, getLanguage } from './language'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ChevronRight,
  FilePlus2,
  FileJson,
  Table2,
  Printer,
  FileImage,
  FolderOpen,
  Scissors,
  X,
} from 'lucide-react'
import type { Modal } from './Editor'
import { launch } from './launch'
import { Stock } from './Stock'
import { sampleJobs, newJob } from './samples'
import { demonstrations } from './witness'
import { area, dim, summary, pct, instruction } from './metrics'
import type { Job, Plan, Rect } from './types'
import { parseJob, readCSV, partsCSV, planCSV, cutsCSV, sheetSVG } from './io'

const titles = (): Record<Modal, string> => ({
  projects: tr('新建与示例', 'New & examples'),
  import: tr('导入项目或清单', 'Import a project or parts'),
  help: tr('使用指南', 'User guide'),
  export: tr('导出与打印', 'Export and print'),
  compare: tr('方案对比', 'Compare layouts'),
  waste: tr('余料明细', 'Offcut details'),
  steps: tr('切割顺序', 'Cut sequence'),
  rename: tr('修改项目名称', 'Rename project'),
  stock: tr('原板试算', 'Compare stock sizes'),
})
export const modes = () => [tr('智能排版', 'Optimized'), tr('基础排版', 'Baseline'), tr('手工排版', 'Manual')]

function save(name: string, text: string, mime = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}
type Props = {
  labels: string[]
  eligible: boolean
  selectExtra: (p: Plan) => void
  modal: Modal
  close: () => void
  job: Job
  load: (j: Job) => void
  plans?: Plan[]
  mode: number
  index: number
  switchTo: (i: number) => void
  go: (index: number, r?: Rect, step?: number) => void
}
export function Dialogs({
  labels,
  eligible,
  selectExtra,
  modal,
  close,
  job,
  load,
  plans,
  mode,
  index,
  switchTo,
  go,
}: Props) {
  const samples = sampleJobs()
  const ref = useRef<HTMLDialogElement>(null)
  const [title, name] = useState(job.title)
  const [data, setData] = useState('')
  const [working, busy] = useState(false)
  const task = useRef<ReturnType<typeof launch> | undefined>(undefined)
  function search() {
    busy(true)
    show('')
    function stop() {
      busy(false)
      task.current?.stop()
      task.current = undefined
    }
    try {
      const request = launch()
      task.current = request
      request.worker.onmessage = ({ data }) => {
        if (request !== task.current) return
        stop()
        if (data.single) selectExtra(data.single)
        else
          show(
            data.error ??
              tr(
                '本次搜索未找到单板排法，仍可能有更好的方案。',
                'No single-sheet layout found within this search. Other layouts may exist.',
              ),
          )
      }
      request.worker.onerror = () => {
        stop()
        show(tr('无法启动单板搜索。', 'Could not start the single-sheet search.'))
      }
      request.worker.postMessage({ job, deep: true, language: getLanguage() })
    } catch {
      stop()
      show(tr('无法启动单板搜索。', 'Could not start the single-sheet search.'))
    }
  }
  const [warn, show] = useState('')
  const [price, cost] = useState('')
  const [threshold, filter] = useState(0)
  const current = plans?.[mode]
  const stats = plans?.map((p) => summary(job, p))
  const m = stats?.[mode]
  const sheet = current?.sheets[index]
  const filename = job.title + '-' + labels[mode] + '-'
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => {
      node.close()
      task.current?.stop()
      task.current = undefined
    }
  }, [])
  function apply(input: string) {
    try {
      const text = input.trim()
      load(parseJob(text.startsWith('{') ? JSON.parse(text) : { ...job, parts: readCSV(text) }))
    } catch (e) {
      show(
        e instanceof SyntaxError
          ? tr('JSON 格式有误，请检查文件。', 'Check the JSON syntax.')
          : (e as Error).message,
      )
    }
  }
  const waste = m?.waste.filter((w) => Math.min(w.w, w.h) >= threshold) ?? []
  return (
    <dialog
      ref={ref}
      aria-label={titles()[modal]}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="heading">
          <h2>{titles()[modal]}</h2>
          <button className="icon" aria-label={tr('关闭', 'Close')} onClick={close}>
            <X />
          </button>
        </div>
        <div className="content">
          {modal === 'projects' && (
            <>
              <button className="option" onClick={() => load(newJob())}>
                <FilePlus2 />
                {tr('新建项目', 'New project')}
                <ChevronRight />
              </button>
              <h3>{tr('示例清单', 'Sample cut lists')}</h3>
              {samples.map((j) => (
                <button key={j.title} className="option" onClick={() => load(j)}>
                  {j.title}
                  <span>{dim(j)} mm</span>
                  <ChevronRight />
                </button>
              ))}
              <h3>{tr('算法挑战', 'Layout challenges')}</h3>
              <p>
                {tr(
                  '打开后点「方案对比」，逐刀检查算法与手工排法的差别。',
                  'Open Compare to see how the automatic and manual layouts differ, cut by cut.',
                )}
              </p>
              {demonstrations.map(({ job: j }, i) => {
                const title = tr(j.title, i === 0 ? 'Staggered columns' : 'Four staggered layers')
                return (
                  <button className="option" key={j.title} onClick={() => load({ ...j, title })}>
                    {title}
                    <span>
                      {j.parts.length} {tr('件 · 单张可完成', 'parts · Fits on one sheet')}
                    </span>
                    <ChevronRight />
                  </button>
                )
              })}
              <p>
                {tr(
                  '切换项目将替换本机草稿。本次会话可撤销，重要清单请先导出 JSON。',
                  'Loading a project replaces your local draft. You can undo this now. Export important work as JSON first.',
                )}
              </p>
            </>
          )}
          {modal === 'rename' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (title.trim()) load({ ...job, title: title.trim() })
              }}
            >
              <input
                className="title-field"
                aria-label={tr('项目名称', 'Project name')}
                value={title}
                maxLength={64}
                onChange={(e) => name(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
              <button className="primary" disabled={!title.trim()}>
                {tr('保存名称', 'Save name')}
              </button>
            </form>
          )}
          {modal === 'stock' && <Stock job={job} load={load} />}
          {modal === 'import' && (
            <>
              <p>
                {tr(
                  '打开 JSON 会替换整个项目。CSV 或表格粘贴只替换零件，沿用当前原板规格。操作可撤销。',
                  'JSON replaces the whole project. Pasting a table or importing CSV replaces just the parts and keeps your stock settings. You can undo either change.',
                )}
              </p>
              <label className="file">
                <FolderOpen />
                {tr('选择本地文件', 'Choose a local file')}
                <input
                  type="file"
                  accept=".json,.csv,.tsv,.txt"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    e.target.value = ''
                    if (f.size > 1048576)
                      return show(tr('文件需小于 1 MiB', 'Use a file smaller than 1 MiB.'))
                    try {
                      apply(await f.text())
                    } catch {
                      show(tr('文件读取失败', 'Could not read the file.'))
                    }
                  }}
                />
              </label>
              <h3>{tr('或从电子表格粘贴，包含表头', 'Or paste a spreadsheet with headers')}</h3>
              <textarea
                aria-label={tr('粘贴清单', 'Paste parts list')}
                placeholder={tr(
                  '名称,宽,高,数量,允许旋转\n侧板,780,410,2,否\n层板,742,380,4,是',
                  'Name,Width,Height,Quantity,Rotate\nSide,780,410,2,No\nShelf,742,380,4,Yes',
                )}
                value={data}
                onChange={(e) => {
                  show('')
                  setData(e.target.value)
                }}
              />
              {warn && (
                <p className="alert" role="alert">
                  {warn}
                </p>
              )}
              <div className="row">
                <button
                  className="quiet"
                  onClick={() =>
                    save(tr('寸木-清单模板.csv', 'Grainplan-example.csv'), partsCSV(samples[0].parts))
                  }
                >
                  <ArrowDownToLine />
                  {tr('下载 CSV 示例', 'Download sample CSV')}
                </button>
                <button className="primary" disabled={!data.trim()} onClick={() => apply(data)}>
                  {tr('导入文本', 'Import text')}
                </button>
              </div>
            </>
          )}
          {modal === 'export' && current && (
            <>
              <p>
                {job.title} · {labels[mode]} {tr('· 共', '·')} {current.sheets.length}{' '}
                {tr('张原板', current.sheets.length === 1 ? 'sheet' : 'sheets')}
              </p>
              <button
                className="option"
                onClick={() => save(job.title + '.json', JSON.stringify(job, null, 2), 'application/json')}
              >
                <FileJson />
                {tr('项目文件', 'Project file')}
                <span>{tr('JSON · 可重新打开', 'JSON · Reopen later')}</span>
              </button>
              <button
                className="option"
                onClick={() => save(job.title + tr('-清单.csv', '-parts.csv'), partsCSV(job.parts))}
              >
                <Table2 />
                {tr('零件清单', 'Parts list')}
                <span>{tr('CSV · 可重新导入', 'CSV · Reimport later')}</span>
              </button>
              <button
                className="option"
                onClick={() => save(filename + tr('零件坐标.csv', 'coordinates.csv'), planCSV(job, current))}
              >
                <Table2 />
                {tr('零件坐标', 'Part coordinates')}
                <span>{tr('全部原板 · CSV', 'All sheets · CSV')}</span>
              </button>
              <button
                className="option"
                onClick={() => save(filename + tr('切割顺序.csv', 'cuts.csv'), cutsCSV(job, current))}
              >
                <Scissors />
                {tr('切割顺序', 'Cut sequence')}
                <span>{tr('全部原板 · CSV', 'All sheets · CSV')}</span>
              </button>
              <button
                className="option"
                onClick={() =>
                  save(
                    filename + tr('第', 'Sheet-') + (index + 1) + tr('张.svg', '.svg'),
                    sheetSVG(job, current, index),
                    'image/svg+xml',
                  )
                }
              >
                <FileImage />
                {tr('当前图纸', 'Current drawing')}
                <span>
                  {tr('第', 'Sheet')} {index + 1} {tr('张 · SVG', '· SVG')}
                </span>
              </button>
              <button
                className="option"
                onClick={() => {
                  close()
                  setTimeout(() => window.print(), 120)
                }}
              >
                <Printer />
                {tr('打印或保存 PDF', 'Print or save PDF')}
                <span>{tr('全部原板 · A4 横向', 'All sheets · A4 landscape')}</span>
              </button>
              <p>
                {tr(
                  '项目文件保存规格和清单，打开后会重新排版。留存当前方案请同时导出图纸与切割顺序。',
                  'Reopening a project recalculates the layout. To keep these exact cuts, save the drawing and the cut sequence too.',
                )}
              </p>
            </>
          )}
          {modal === 'compare' && stats && m && (
            <>
              <p>
                {labels.includes(tr('手工排版', 'Manual'))
                  ? tr(
                      '手工排版来自示例的已知解，独立通过了同一套逐刀校验。',
                      'The sample includes a known manual solution. It passes the same independent cut checks.',
                    )
                  : tr(
                      '基础方案按面积降序，选第一块能放下的板面。智能方案优先节省板材，张数相同时再减少刀数。',
                      'The baseline places the largest parts first on the first sheet that fits. Optimization minimizes sheets first, then cuts.',
                    )}
              </p>
              <div className="chart">
                {stats.map((s, i) => (
                  <button
                    className={'comparison ' + (mode === i ? 'current' : '')}
                    onClick={() => switchTo(i)}
                    key={i}
                  >
                    <div className="row">
                      <strong>
                        {labels[i]} {mode === i && tr('· 当前', '· Current')}
                      </strong>
                      <b>
                        {s.sheets} {tr('张', s.sheets === 1 ? 'sheet' : 'sheets')}　{s.cuts}{' '}
                        {tr('刀', s.cuts === 1 ? 'cut' : 'cuts')}　{pct(s.efficiency)}
                      </b>
                    </div>
                    <div className="track">
                      <span style={{ width: s.efficiency * 100 + '%' }} />
                    </div>
                    <span>
                      {tr('累计切长', 'Cut length')} {(s.travel / 1000).toFixed(2)}{' '}
                      {tr('m · 最大余料', 'm · Largest offcut')}{' '}
                      {s.waste.length ? dim(s.waste[0]) + ' mm' : tr('无', 'None')}
                    </span>
                  </button>
                ))}
              </div>
              {eligible && (
                <div className="extra">
                  <p>
                    {tr(
                      '成品总面积未超过单张可用面积，但常规搜索用了多张。可以重新组合零件，单独寻找一张板的排法。',
                      'Your parts fit within one sheet by area, but the current plan uses several. Try rearranging them with a separate search.',
                    )}
                  </p>
                  <button className="primary" onClick={search} disabled={working}>
                    {working
                      ? tr('正在搜索…', 'Searching…')
                      : tr('尝试单板补搜', 'Try a single-sheet search')}
                  </button>
                  {warn && <p role="status">{warn}</p>}
                </div>
              )}
              {labels[mode] === tr('单板补搜', 'Single-sheet search') && (
                <p>
                  {tr(
                    '当前使用单板补搜的结果。该可选搜索独立于智能排版和基础排版。',
                    'This plan uses the optional single-sheet search, independent of both standard layouts.',
                  )}
                </p>
              )}
              <p>
                {tr(
                  '点选上方方案查看排版。按成品面积与修边后可用面积计算，理论下限为',
                  'Select a layout to view it. The minimum sheet count by usable area after trimming is',
                )}{' '}
                {m.lower}
                {tr(' 张。', '. ')}
                {m.lower === stats[0].sheets
                  ? tr('智能方案已达到板数下限。', 'The optimized layout reaches this lower bound.')
                  : m.pieces <= 8
                    ? tr('本单已执行小规模精确搜索。', 'Exact small-job search complete.')
                    : tr(
                        '实际需求还受锯缝和方向限制，智能方案不保证最优。',
                        'Kerf and orientation can increase the count. This layout may not be optimal.',
                      )}
              </p>
              <div className="row">
                <label>
                  {tr('每张价格（元）', 'Price per sheet (CNY)')}
                  <input
                    aria-label={tr('每张价格', 'Price per sheet')}
                    className="price"
                    type="number"
                    min="0"
                    max="1000000"
                    placeholder={tr('选填', 'Optional')}
                    value={price}
                    onChange={(e) => cost(e.target.value)}
                  />
                </label>
                {+price > 0 && +price <= 1000000 && (
                  <b>
                    {tr('智能方案较基础省 ¥', 'Savings over baseline · ¥')}
                    {((stats[1].sheets - stats[0].sheets) * +price).toFixed(2)}
                  </b>
                )}
              </div>
              <h3>{tr('当前方案的用料去向', 'Material use')}</h3>
              {(
                [
                  [tr('成品', 'Parts'), m.product],
                  [tr('余料', 'Offcuts'), m.leftover],
                  [tr('锯缝', 'Kerf'), m.loss],
                  [tr('修边', 'Trim'), m.trim],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="row datum">
                  {k}
                  <span>
                    {(v / 1e6).toFixed(4)} m²　{pct(v / m.gross)}
                  </span>
                </div>
              ))}
            </>
          )}
          {modal === 'waste' && m && (
            <>
              <div className="row">
                <label>
                  {tr('最短边至少', 'Minimum short edge')}{' '}
                  <input
                    className="price"
                    type="number"
                    min="0"
                    value={threshold || ''}
                    placeholder="0"
                    onChange={(e) => filter(Math.max(0, +e.target.value))}
                  />{' '}
                  mm
                </label>
                <b>
                  {waste.length} {tr('块 ·', waste.length === 1 ? 'offcut ·' : 'offcuts ·')}{' '}
                  {(waste.reduce((s, r) => s + area(r), 0) / 1e6).toFixed(3)} m²
                </b>
              </div>
              <p>
                {tr(
                  '按面积从大到小排列。选择一项可定位到板上。坐标取余料左上角。',
                  'Sorted by area, largest first. Select an offcut to locate its top-left corner on the sheet.',
                )}
              </p>
              {!waste.length && <p>{tr('没有符合条件的余料。', 'No offcuts match this filter.')}</p>}
              {waste.map((r, i) => (
                <button key={i} className="option" onClick={() => go(r.i, r)}>
                  #{r.i + 1}　{dim(r)} mm
                  <span>
                    X {r.x}　Y {r.y}
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </>
          )}
          {modal === 'steps' && sheet && (
            <>
              <p>
                {tr('第', 'Sheet')} {index + 1}{' '}
                {tr(
                  '张，先完成四边预修。位置从当前待切块的左边或上边量起，单位 mm。',
                  '· Trim all four edges first. Measure in mm from the left or top of the current piece.',
                )}
              </p>
              {sheet.cuts.map((c, k) => {
                const t = instruction(c)
                return (
                  <button key={k} className="option" onClick={() => go(index, undefined, k)}>
                    {k + 1}. {t.direction}　{tr('距', 'from ')}
                    {t.edge} {t.distance}
                    <span>{dim(c)}</span>
                    <ChevronRight />
                  </button>
                )
              })}
              {!sheet.cuts.length && (
                <p>
                  {tr('修边后已是成品，无需分割。', 'Trimming completes this part. No more cuts needed.')}
                </p>
              )}
            </>
          )}
          {modal === 'help' && (
            <>
              <h3>{tr('从一份清单开始', 'Start with a cut list')}</h3>
              <p>
                {tr(
                  '输入整数毫米。每单使用同规格、同材质的矩形原板，最多 60 行、300 件。修改后自动排版。点清单的色标定位零件，点板上零件查看位置，放大后拖动画布。',
                  'Enter whole millimeters. Use rectangular sheets of one size and material per job, up to 60 rows and 300 parts. The layout updates as you edit. Select a color marker to find a part or click the part to see its position. Zoom in to drag the view.',
                )}
              </p>
              <h3>{tr('方向与锯缝', 'Orientation and kerf')}</h3>
              <p>
                {tr(
                  '宽沿水平方向，高沿垂直方向。勾选可转时允许交换宽高，图中 ↻ 表示已转动。单边修边从四边分别扣除。最后的窄边不足一条锯缝时，按实际余宽计损耗。',
                  'Width runs horizontally and height vertically. Turn allows a 90° rotation, marked ↻ on the drawing. Trim applies to each edge. If the last strip is narrower than the kerf, only its actual width counts as loss.',
                )}
              </p>
              <h3>{tr('逐刀回放', 'Replay')}</h3>
              <p>
                {tr(
                  '每刀贯穿一整块待切矩形，橙色虚线是下一刀的起始边，锯缝向右或向下占用。刀数不含修边。拆件视图的厚度和间距仅作示意。',
                  'Each cut crosses the entire current rectangle. The orange dashed line marks where the next cut starts. Kerf extends right or down. Cut counts exclude trimming. Thickness and spacing in the exploded view are illustrative.',
                )}
              </p>
              <h3>{tr('怎样看结果', 'Read the results')}</h3>
              <p>
                {tr(
                  '利用率为成品面积除以原板总面积。点击方案对比可切换排法。8 件以内对板数做精确搜索，大单可能有更省的方案。9 至 18 件时，如果按面积有希望排进一张但智能排版用了多张，可以在方案对比中尝试单板补搜。计算不涉及夹持余量、设备行程、板材缺陷和封边，实际加工前需另行复核。',
                  'Utilization is finished area divided by total stock area. Use Compare to switch layouts. The search minimizes sheet count exactly for up to eight parts. Larger jobs may have better solutions. For 9 to 18 parts that fit on one sheet by area but use more, try the single-sheet search in Compare. Check clamps, machine travel, material defects and edge banding separately before cutting.',
                )}
              </p>
              <h3>{tr('本地存储与快捷键', 'Local storage and shortcuts')}</h3>
              <p>
                {tr(
                  '当前浏览器只保存最近一份通过校验的草稿。Ctrl / ⌘ + Z 撤销，Shift + Ctrl / ⌘ + Z 重做。换设备或移动本文件前请导出 JSON。',
                  'The browser keeps only the latest validated draft. Press Ctrl / ⌘ + Z to undo and add Shift to redo. Export JSON before moving this file or changing devices.',
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
