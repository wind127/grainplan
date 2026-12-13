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
import { samples, blank } from './samples'
import { demonstrations } from './witness'
import { area, dim, summary, pct, instruction } from './metrics'
import type { Job, Plan, Rect } from './types'
import { parseJob, readCSV, partsCSV, planCSV, cutsCSV, sheetSVG } from './io'

const titles: Record<Modal, string> = {
  projects: '新建与示例',
  import: '导入项目或清单',
  help: '使用指南',
  export: '导出与打印',
  compare: '方案对比',
  waste: '余料明细',
  steps: '切割顺序',
  rename: '修改项目名称',
  stock: '原板试算',
}
export const modes = ['智能排版', '基础排版', '手工排版']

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
        else show(data.error ?? '本次搜索未找到单板排法，仍可能有更好的方案。')
      }
      request.worker.onerror = () => {
        stop()
        show('无法启动单板搜索。')
      }
      request.worker.postMessage({ job, deep: true })
    } catch {
      stop()
      show('无法启动单板搜索。')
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
      show(e instanceof SyntaxError ? 'JSON 格式有误，请检查文件。' : (e as Error).message)
    }
  }
  const waste = m?.waste.filter((w) => Math.min(w.w, w.h) >= threshold) ?? []
  return (
    <dialog
      ref={ref}
      aria-label={titles[modal]}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="heading">
          <h2>{titles[modal]}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="content">
          {modal === 'projects' && (
            <>
              <button className="option" onClick={() => load(blank)}>
                <FilePlus2 />
                新建项目
                <ChevronRight />
              </button>
              <h3>示例清单</h3>
              {samples.map((j) => (
                <button key={j.title} className="option" onClick={() => load(j)}>
                  {j.title}
                  <span>{dim(j)} mm</span>
                  <ChevronRight />
                </button>
              ))}
              <h3>算法挑战</h3>
              <p>打开后点「方案对比」，逐刀检查算法与手工排法的差别。</p>
              {demonstrations.map(({ job: j }) => (
                <button className="option" key={j.title} onClick={() => load(j)}>
                  {j.title}
                  <span>{j.parts.length} 件 · 单张可完成</span>
                  <ChevronRight />
                </button>
              ))}
              <p>切换项目将替换本机草稿。本次会话可撤销，重要清单请先导出 JSON。</p>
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
                aria-label="项目名称"
                value={title}
                maxLength={64}
                onChange={(e) => name(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
              <button className="primary" disabled={!title.trim()}>
                保存名称
              </button>
            </form>
          )}
          {modal === 'stock' && <Stock job={job} load={load} />}
          {modal === 'import' && (
            <>
              <p>打开 JSON 会替换整个项目。CSV 或表格粘贴只替换零件，沿用当前原板规格。操作可撤销。</p>
              <label className="file">
                <FolderOpen />
                选择本地文件
                <input
                  type="file"
                  accept=".json,.csv,.tsv,.txt"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    e.target.value = ''
                    if (f.size > 1048576) return show('文件需小于 1 MiB')
                    try {
                      apply(await f.text())
                    } catch {
                      show('文件读取失败')
                    }
                  }}
                />
              </label>
              <h3>或从电子表格粘贴，包含表头</h3>
              <textarea
                aria-label="粘贴清单"
                placeholder={'名称,宽,高,数量,允许旋转\n侧板,780,410,2,否\n层板,742,380,4,是'}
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
                  onClick={() => save('寸木-清单模板.csv', partsCSV(samples[0].parts))}
                >
                  <ArrowDownToLine />
                  下载 CSV 示例
                </button>
                <button className="primary" disabled={!data.trim()} onClick={() => apply(data)}>
                  导入文本
                </button>
              </div>
            </>
          )}
          {modal === 'export' && current && (
            <>
              <p>
                {job.title} · {labels[mode]} · 共 {current.sheets.length} 张原板
              </p>
              <button
                className="option"
                onClick={() => save(job.title + '.json', JSON.stringify(job, null, 2), 'application/json')}
              >
                <FileJson />
                项目文件<span>JSON · 可重新打开</span>
              </button>
              <button className="option" onClick={() => save(job.title + '-清单.csv', partsCSV(job.parts))}>
                <Table2 />
                零件清单<span>CSV · 可重新导入</span>
              </button>
              <button
                className="option"
                onClick={() => save(filename + '零件坐标.csv', planCSV(job, current))}
              >
                <Table2 />
                零件坐标<span>全部原板 · CSV</span>
              </button>
              <button
                className="option"
                onClick={() => save(filename + '切割顺序.csv', cutsCSV(job, current))}
              >
                <Scissors />
                切割顺序<span>全部原板 · CSV</span>
              </button>
              <button
                className="option"
                onClick={() =>
                  save(
                    filename + '第' + (index + 1) + '张.svg',
                    sheetSVG(job, current, index),
                    'image/svg+xml',
                  )
                }
              >
                <FileImage />
                当前图纸<span>第 {index + 1} 张 · SVG</span>
              </button>
              <button
                className="option"
                onClick={() => {
                  close()
                  setTimeout(() => window.print(), 120)
                }}
              >
                <Printer />
                打印或保存 PDF<span>全部原板 · A4 横向</span>
              </button>
              <p>项目文件保存规格和清单，打开后会重新排版。留存当前方案请同时导出图纸与切割顺序。</p>
            </>
          )}
          {modal === 'compare' && stats && m && (
            <>
              <p>
                {labels.includes('手工排版')
                  ? '手工排版来自示例的已知解，独立通过了同一套逐刀校验。'
                  : '基础方案按面积降序，选第一块能放下的板面。智能方案优先节省板材，张数相同时再减少刀数。'}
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
                        {labels[i]} {mode === i && '· 当前'}
                      </strong>
                      <b>
                        {s.sheets} 张　{s.cuts} 刀　{pct(s.efficiency)}
                      </b>
                    </div>
                    <div className="track">
                      <span style={{ width: s.efficiency * 100 + '%' }} />
                    </div>
                    <span>
                      累计切长 {(s.travel / 1000).toFixed(2)} m · 最大余料{' '}
                      {s.waste.length ? dim(s.waste[0]) + ' mm' : '无'}
                    </span>
                  </button>
                ))}
              </div>
              {eligible && (
                <div className="extra">
                  <p>
                    成品总面积未超过单张可用面积，但常规搜索用了多张。可以重新组合零件，单独寻找一张板的排法。
                  </p>
                  <button className="primary" onClick={search} disabled={working}>
                    {working ? '正在搜索…' : '尝试单板补搜'}
                  </button>
                  {warn && <p role="status">{warn}</p>}
                </div>
              )}
              {labels[mode] === '单板补搜' && (
                <p>当前使用单板补搜的结果。该可选搜索独立于智能排版和基础排版。</p>
              )}
              <p>
                点选上方方案查看排版。按成品面积与修边后可用面积计算，理论下限为 {m.lower} 张。
                {m.lower === stats[0].sheets
                  ? '智能方案已达到板数下限。'
                  : m.pieces <= 8
                    ? '本单已执行小规模精确搜索。'
                    : '实际需求还受锯缝和方向限制，智能方案不保证最优。'}
              </p>
              <div className="row">
                <label>
                  每张价格（元）
                  <input
                    aria-label="每张价格"
                    className="price"
                    type="number"
                    min="0"
                    max="1000000"
                    placeholder="选填"
                    value={price}
                    onChange={(e) => cost(e.target.value)}
                  />
                </label>
                {+price > 0 && +price <= 1000000 && (
                  <b>智能方案较基础省 ¥{((stats[1].sheets - stats[0].sheets) * +price).toFixed(2)}</b>
                )}
              </div>
              <h3>当前方案的用料去向</h3>
              {(
                [
                  ['成品', m.product],
                  ['余料', m.leftover],
                  ['锯缝', m.loss],
                  ['修边', m.trim],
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
                  最短边至少{' '}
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
                  {waste.length} 块 · {(waste.reduce((s, r) => s + area(r), 0) / 1e6).toFixed(3)} m²
                </b>
              </div>
              <p>按面积从大到小排列。选择一项可定位到板上。坐标取余料左上角。</p>
              {!waste.length && <p>没有符合条件的余料。</p>}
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
              <p>第 {index + 1} 张，先完成四边预修。位置从当前待切块的左边或上边量起，单位 mm。</p>
              {sheet.cuts.map((c, k) => {
                const t = instruction(c)
                return (
                  <button key={k} className="option" onClick={() => go(index, undefined, k)}>
                    {k + 1}. {t.direction}　距{t.edge} {t.distance}
                    <span>{dim(c)}</span>
                    <ChevronRight />
                  </button>
                )
              })}
              {!sheet.cuts.length && <p>修边后已是成品，无需分割。</p>}
            </>
          )}
          {modal === 'help' && (
            <>
              <h3>从一份清单开始</h3>
              <p>
                输入整数毫米。每单使用同规格、同材质的矩形原板，最多 60 行、300
                件。修改后自动排版。点清单的色标定位零件，点板上零件查看位置，放大后拖动画布。
              </p>
              <h3>方向与锯缝</h3>
              <p>
                宽沿水平方向，高沿垂直方向。勾选可转时允许交换宽高，图中 ↻
                表示已转动。单边修边从四边分别扣除。最后的窄边不足一条锯缝时，按实际余宽计损耗。
              </p>
              <h3>逐刀回放</h3>
              <p>
                每刀贯穿一整块待切矩形，橙色虚线是下一刀的起始边，锯缝向右或向下占用。刀数不含修边。拆件视图的厚度和间距仅作示意。
              </p>
              <h3>怎样看结果</h3>
              <p>
                利用率为成品面积除以原板总面积。点击方案对比可切换排法。8
                件以内对板数做精确搜索，大单可能有更省的方案。9 至 18
                件时，如果按面积有希望排进一张但智能排版用了多张，可以在方案对比中尝试单板补搜。计算不涉及夹持余量、设备行程、板材缺陷和封边，实际加工前需另行复核。
              </p>
              <h3>本地存储与快捷键</h3>
              <p>
                当前浏览器只保存最近一份通过校验的草稿。Ctrl / ⌘ + Z 撤销，Shift + Ctrl / ⌘ + Z
                重做。换设备或移动本文件前请导出 JSON。
              </p>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
