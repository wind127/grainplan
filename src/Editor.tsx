import { tr } from './language'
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
    edit({
      ...job,
      parts: [...job.parts, { id, name: tr('新零件', 'New part'), w: 300, h: 200, qty: 1, rotate: false }],
    })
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
            {tr('原板规格', 'Stock')}
          </h2>
          <button onClick={() => open('stock')} className="quiet">
            {tr('原板试算', 'Compare sizes')}
            <ChevronDown size={14} />
          </button>
        </div>
        <div className="stock-grid">
          {stock('w', tr('原板宽', 'Sheet width'))}
          {stock('h', tr('原板高', 'Sheet height'))}
          {stock('kerf', tr('锯缝', 'Kerf'))}
          {stock('trim', tr('单边修边', 'Trim per edge'))}
        </div>
      </section>
      <section className="bill">
        <div className="heading">
          <h2>
            <ClipboardList />
            {tr('零件清单', 'Parts')}{' '}
            <span className="counter">
              {count} {tr('件', 'pcs')}
            </span>
          </h2>
          <button className="quiet green" onClick={() => open('import')}>
            <Import size={15} />
            {tr('导入', 'Import')}
          </button>
        </div>
        <div className="table-head part-grid">
          <span>{tr('名称', 'Name')}</span>
          <span>{tr('宽', 'Width')}</span>
          <span>{tr('高', 'Height')}</span>
          <span>{tr('数量', 'Qty')}</span>
          <span title={tr('勾选后允许宽高互换', 'Allow swapping width and height')}>
            {tr('可转', 'Turn')}
          </span>
        </div>
        <div className="rows" ref={list}>
          {job.parts.map((part, i) => {
            const id = part.id
            const update = (d: Partial<Part>, field?: string) =>
              edit(
                { ...job, parts: job.parts.map((p) => (p.id === id ? { ...p, ...d } : p)) },
                field ? field + ':' + id : undefined,
              )
            const label = tr('第', 'Row ') + (i + 1) + tr('行', ' ')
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
                    title={tr('定位 ', 'Locate ') + part.name}
                    aria-label={tr('定位', 'Locate ') + label}
                    onClick={() => inspect(id)}
                  >
                    {code(i)}
                  </button>
                  <input
                    aria-label={label + tr('名称', 'name')}
                    type="text"
                    value={part.name}
                    title={part.name}
                    onChange={(e) => update({ name: e.target.value }, 'name')}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
                {field('w', tr('宽', 'width'))}
                {field('h', tr('高', 'height'))}
                {field('qty', tr('数量', 'quantity'))}
                <button
                  className="tick"
                  aria-pressed={part.rotate}
                  aria-label={label + tr('允许旋转', 'allow rotation')}
                  title={
                    part.rotate
                      ? tr('允许旋转 90°', 'Rotation allowed (90°)')
                      : tr('锁定方向', 'Orientation locked')
                  }
                  onClick={() => update({ rotate: !part.rotate })}
                >
                  <span>{part.rotate && <Check size={13} strokeWidth={3} />}</span>
                </button>
                <button
                  className="trash"
                  aria-label={tr('移除', 'Remove ') + label}
                  title={tr('移除此行', 'Remove row')}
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
          {tr('添加零件', 'Add part')}
        </button>
        <div className="hint">
          <RotateCw size={13} />
          {tr(
            '勾选「可转」允许转动 90°，有纹向要求时取消勾选。',
            'Select Turn to allow 90° rotation. Clear it for a fixed grain direction.',
          )}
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
          {tr('新建与示例', 'New & examples')}
        </button>
        <span>
          <SquareStack size={14} />
          {tr('单位 mm', 'mm')}
        </span>
      </div>
    </>
  )
}
