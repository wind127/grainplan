import type { Job, Part } from './types'
import {
  Check,
  ChevronDown,
  Import,
  Plus,
  SquareStack,
  Trash2,
  RotateCw,
  Layers,
  ClipboardList,
  FolderOpen,
} from 'lucide-react'
import { code, color } from './metrics'
import { useRef } from 'react'

export type Modal =
  'projects' | 'import' | 'help' | 'export' | 'compare' | 'waste' | 'steps' | 'rename' | 'stock'
type Props = {
  job: Job
  edit: (j: Job, key?: string) => void
  open: (m: Modal) => void
  inspect: (id: string) => void
  hover: (id?: string) => void
  active?: string
  error?: string
}

function NumberBox({ v, label, set }: { v: number; label: string; set: (v: number) => void }) {
  return (
    <input
      aria-label={label}
      type="number"
      inputMode="numeric"
      step="1"
      value={isNaN(v) ? '' : v}
      onChange={(e) => set(e.target.valueAsNumber)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}
export function Editor({ job, edit, open, inspect, hover, active, error }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const stock = (k: 'w' | 'h' | 'kerf' | 'trim', label: string) => (
    <label>
      <span>{label}</span>
      <NumberBox v={job[k]} label={label} set={(v) => edit({ ...job, [k]: v }, k)} />
    </label>
  )
  function add() {
    let id = 'P' + (job.parts.length + 1)
    while (job.parts.some((p) => p.id === id)) id += 'a'
    edit({ ...job, parts: [...job.parts, { id, name: '新零件', w: 300, h: 200, qty: 1, rotate: false }] })
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLInputElement>('.part:last-child input')?.select(),
    )
  }
  const count = job.parts.reduce((n, p) => n + (p.qty || 0), 0)
  return (
    <>
      <section className="stock">
        <div className="heading">
          <h2>
            <Layers />
            原板规格
          </h2>
          <button onClick={() => open('stock')} className="quiet">
            原板试算
            <ChevronDown size={14} />
          </button>
        </div>
        <div className="stock-grid">
          {stock('w', '原板宽')}
          {stock('h', '原板高')}
          {stock('kerf', '锯缝')}
          {stock('trim', '单边修边')}
        </div>
      </section>
      <section className="bill">
        <div className="heading">
          <h2>
            <ClipboardList />
            零件清单 <span className="counter">{count} 件</span>
          </h2>
          <button className="quiet green" onClick={() => open('import')}>
            <Import size={15} />
            导入
          </button>
        </div>
        <div className="table-head part-grid">
          <span>名称</span>
          <span>宽</span>
          <span>高</span>
          <span>数量</span>
          <span title="勾选后允许宽高互换">可转</span>
        </div>
        <div className="rows" ref={list}>
          {job.parts.map((part, i) => {
            const id = part.id
            const update = (d: Partial<Part>, field?: string) =>
              edit(
                { ...job, parts: job.parts.map((p) => (p.id === id ? { ...p, ...d } : p)) },
                field ? field + ':' + id : undefined,
              )
            const label = '第' + (i + 1) + '行'
            const field = (k: 'w' | 'h' | 'qty', name: string) => (
              <NumberBox label={label + name} v={part[k]} set={(v) => update({ [k]: v }, k)} />
            )
            return (
              <div
                className={'part part-grid ' + (active === id ? 'chosen' : '')}
                key={id}
                onMouseEnter={() => hover(id)}
                onMouseLeave={() => hover(undefined)}
              >
                <div className="name">
                  <button
                    className="code"
                    style={{ background: color(i) }}
                    title={'定位 ' + part.name}
                    aria-label={'定位' + label}
                    onClick={() => inspect(id)}
                  >
                    {code(i)}
                  </button>
                  <input
                    aria-label={label + '名称'}
                    type="text"
                    value={part.name}
                    title={part.name}
                    onChange={(e) => update({ name: e.target.value }, 'name')}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
                {field('w', '宽')}
                {field('h', '高')}
                {field('qty', '数量')}
                <button
                  className="tick"
                  aria-pressed={part.rotate}
                  aria-label={label + '允许旋转'}
                  title={part.rotate ? '允许旋转 90°' : '锁定方向'}
                  onClick={() => update({ rotate: !part.rotate })}
                >
                  <span>{part.rotate && <Check size={13} strokeWidth={3} />}</span>
                </button>
                <button
                  className="trash"
                  aria-label={'移除' + label}
                  title="移除此行"
                  onClick={() => {
                    hover()
                    edit({ ...job, parts: job.parts.filter((p) => p !== part) })
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          })}
        </div>
        <button className="add" disabled={job.parts.length >= 60} onClick={add}>
          <Plus size={16} />
          添加零件
        </button>
        <div className="hint">
          <RotateCw size={13} />
          勾选「可转」允许转动 90°，有纹向要求时取消勾选。
        </div>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
      </section>
      <div className="left-foot">
        <button className="quiet" onClick={() => open('projects')}>
          <FolderOpen size={16} />
          新建与示例
        </button>
        <span>
          <SquareStack size={14} />
          单位 mm
        </span>
      </div>
    </>
  )
}
