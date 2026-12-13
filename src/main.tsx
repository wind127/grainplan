import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  BadgeCheck,
  Box,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Download,
  FileUp,
  Focus,
  Grid2X2,
  Layers,
  LayoutPanelTop,
  ListOrdered,
  Minus,
  PanelLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  Rotate3D,
  Scissors,
  SkipBack,
  StepBack,
  StepForward,
  Undo2,
  Waves,
  X,
  AlertCircle,
} from 'lucide-react'
import { useJob } from './session'
import { Editor, type Modal } from './Editor'
import { Dialogs, modes } from './Dialogs'
import { Board, Thumbnail, type View } from './Board'
import { area, code, dim, pct, summary, instruction } from './metrics'
import { sheetSVG } from './io'
import { audit } from './audit'
import { demonstrations } from './witness'
import type { Job, Plan, Rect, Sheet, Placement } from './types'

function Logo() {
  return (
    <div className="logo" aria-label="寸木 Grainplan">
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="34" height="34" rx="9" fill="#115d49" />
        <g stroke="#fff" strokeWidth="1.8" strokeLinecap="round">
          <path d="M7 27Q8 9 29 7M12 29Q13 14 29 12M17 29Q18 19 29 17" />
        </g>
        <rect x="22.5" y="22" width="6.5" height="7" rx="1.5" fill="#edc68e" />
      </svg>
      <strong>寸木</strong>
      <b>Grainplan</b>
    </div>
  )
}

function PrintSheets({ job, plan }: { job: Job; plan: Plan }) {
  const [printing, set] = useState(false)
  useEffect(() => {
    const before = () => flushSync(() => set(true)),
      after = () => set(false)
    addEventListener('beforeprint', before)
    addEventListener('afterprint', after)
    return () => {
      removeEventListener('beforeprint', before)
      removeEventListener('afterprint', after)
    }
  }, [])
  return (
    <div id="paper">
      {(printing || plan.sheets.length <= 10) &&
        plan.sheets.map((_, i) => (
          <div key={i} dangerouslySetInnerHTML={{ __html: sheetSVG(job, plan, i) }} />
        ))}
    </div>
  )
}

function Playback({
  sheet,
  stage,
  set,
  steps,
  running,
  toggle,
}: {
  sheet: Sheet
  stage: number
  set: (n: number) => void
  steps: () => void
  running: boolean
  toggle: () => void
}) {
  const total = sheet.cuts.length,
    cut = sheet.cuts[stage]
  const t = cut && instruction(cut)
  return (
    <div className="player">
      <div className="row readout" aria-live="polite">
        {cut ? (
          <>
            <strong>
              第 {stage + 1} / {total} 刀
            </strong>
            <span>
              {t.direction} · 距当前块{t.edge}边 <b>{t.distance} mm</b>
            </span>
            <small>
              待切 {dim(cut)}　原点 ({cut.x}, {cut.y})
            </small>
          </>
        ) : (
          <strong>
            {total ? '本张已完成' : '无需分割'} · {sheet.pieces.length} 件
          </strong>
        )}
        <button className="quiet" onClick={steps} title="切割顺序" aria-label="全部步骤 · 切割顺序">
          <ListOrdered />
          <span>全部步骤</span>
        </button>
      </div>
      <div className="timeline">
        <button className="icon" onClick={() => set(0)} aria-label="回到起点" title="回到起点">
          <SkipBack />
        </button>
        <button
          className="icon"
          disabled={!stage}
          onClick={() => set(stage - 1)}
          aria-label="上一步"
          title="上一步"
        >
          <StepBack />
        </button>
        <button
          className="icon primary"
          onClick={toggle}
          disabled={!total}
          aria-label={running ? '暂停' : '播放'}
        >
          {running ? <Pause /> : <Play />}
        </button>
        <button
          className="icon"
          disabled={stage === total}
          onClick={() => set(stage + 1)}
          aria-label="下一步"
          title="下一步"
        >
          <StepForward />
        </button>
        <input
          aria-label="已完成刀数"
          type="range"
          min="0"
          max={total}
          value={stage}
          onChange={(e) => set(+e.target.value)}
        />
        <span>已切 {stage} 刀</span>
      </div>
    </div>
  )
}

function App() {
  const { job, valid, edit, jump, undo, redo, plans: computed, error, saved } = useJob()
  const [modal, open] = useState<Modal>()
  const [drawer, show] = useState(false)
  const [view, change] = useState<View>('plan')
  const [mode, switchPlan] = useState(0)
  const geometry = JSON.stringify([
    job.w,
    job.h,
    job.trim,
    job.kerf,
    job.parts.map((p) => [p.id, p.w, p.h, p.qty, p.rotate]),
  ])
  const [extra, addPlan] = useState<{ source: string; plan: Plan }>()
  const more = extra?.source === geometry ? extra.plan : undefined
  const [index, sheetAt] = useState(0)
  const [hover, highlight] = useState<string>()
  const [selected, pick] = useState<Rect>()
  const [stage, progress] = useState(0),
    [running, play] = useState(false)
  const [zoom, magnify] = useState(1),
    [angle, rotate] = useState(22)
  const [grainOn, texture] = useState(true)
  const strip = useRef<HTMLDivElement>(null)
  const plans = useMemo(() => {
    if (!computed || !valid) return
    // Hand solutions are explicit comparison data and never fed into solve().
    const example = demonstrations.find(
      (e) =>
        e.job.parts.length === valid.parts.length &&
        e.job.parts.every((p, i) => {
          const part = valid.parts[i]
          return (
            p.id === part.id &&
            p.qty === part.qty &&
            p.w === part.w &&
            p.h === part.h &&
            p.rotate === part.rotate
          )
        }) &&
        e.job.w === valid.w &&
        e.job.h === valid.h &&
        e.job.trim === valid.trim &&
        e.job.kerf === valid.kerf,
    )
    return example && !audit(valid, example.plan).length ? [...computed, example.plan] : computed
  }, [computed, valid])
  const labels = plans?.length === 3 ? modes : modes.slice(0, 2)
  const choices = more && plans ? [...plans, more] : plans
  const names = more ? [...labels, '单板补搜'] : labels
  const plan = choices?.[mode]
  const sheet = plan?.sheets[index]
  const stats = useMemo(() => (valid && plan ? summary(valid, plan) : undefined), [plan, valid])
  const piece = selected && 'id' in selected ? (selected as Placement) : undefined
  const part = piece && job.parts.find((p) => p.id === piece.id)
  const save = plans && plans[1].sheets.length - plans[0].sheets.length
  function reset() {
    pick(undefined)
    progress(0)
    play(false)
    magnify(1)
  }
  function choose(i: number) {
    sheetAt(i)
    reset()
  }
  function enter(v: View) {
    change(v)
    reset()
  }
  function switchTo(i: number) {
    switchPlan(i)
    choose(0)
    change('plan')
    open(undefined)
  }
  function go(i: number, r?: Rect, step?: number) {
    choose(i)
    change(step === undefined ? 'plan' : 'play')
    pick(r)
    progress(step ?? 0)
    open(undefined)
  }
  function selectExtra(p: Plan) {
    addPlan({ source: geometry, plan: p })
    switchTo(plans!.length)
  }
  function load(j: Job) {
    edit(j)
    open(undefined)
    show(false)
    highlight(undefined)
  }
  function inspect(id: string) {
    if (!plan) return
    const spots = plan.sheets.flatMap((s, i) => s.pieces.filter((p) => p.id === id).map((p) => ({ p, i })))
    if (!spots.length) return
    const at = spots.findIndex((x) => x.p.id === piece?.id && x.p.copy === piece.copy)
    const spot = spots[(at + 1) % spots.length]
    go(spot.i, spot.p)
    show(false)
  }
  useEffect(() => {
    const media = matchMedia('(max-width:930px)')
    const close = () => {
      if (!media.matches) show(false)
    }
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])
  function stageAt(n: number) {
    progress(n)
    play(false)
  }
  useEffect(() => {
    switchPlan(0)
    choose(0)
    change('plan')
    addPlan(undefined)
  }, [geometry])
  useEffect(() => {
    if (!running || !sheet || modal) return
    if (stage >= sheet.cuts.length) {
      play(false)
      return
    }
    const timer = setTimeout(() => progress((n) => n + 1), 1450)
    return () => clearTimeout(timer)
  }, [running, sheet, stage, modal])
  useEffect(() => {
    const selected = strip.current?.querySelector('button[aria-pressed=true]')
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [sheet, index])
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape' && !modal) {
        pick(undefined)
        show(false)
        play(false)
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [modal])
  const eligible = !!(
    stats &&
    plans &&
    plans[0].sheets.length > 1 &&
    stats.lower === 1 &&
    stats.pieces <= 18 &&
    stats.pieces >= 9
  )
  const badge =
    mode !== 0
      ? names[mode]
      : more
        ? '有单板解'
        : eligible
          ? '试试单板补搜'
          : plans?.length === 3
            ? '有手工方案'
            : save
              ? '比基础少 ' + save + ' 张'
              : '方案对比'
  const currentView = (k: View, text: string, Icon: typeof Box) => (
    <button aria-pressed={view === k} onClick={() => enter(k)}>
      <Icon />
      {text}
    </button>
  )
  return (
    <>
      <header inert={drawer}>
        <Logo />
        <div className="divide" />
        <button
          className="project"
          aria-label={'修改项目名称 ' + job.title}
          title="修改项目名称"
          onClick={() => open('rename')}
        >
          <strong>{job.title || '新建项目'}</strong>
          <Pencil size={14} />
        </button>
        <div className="history">
          <button
            className="icon"
            aria-label="撤销"
            title="撤销 (Ctrl+Z)"
            disabled={!undo}
            onClick={() => jump(-1)}
          >
            <Undo2 />
          </button>
          <button
            className="icon"
            aria-label="重做"
            title="重做 (Ctrl+Shift+Z)"
            disabled={!redo}
            onClick={() => jump(1)}
          >
            <Redo2 />
          </button>
        </div>
        <div className="spacer" />
        <div className="save" aria-live="polite">
          {saved && <Check size={14} />}
          {error ? '未保存' : !plans ? '计算中…' : saved ? '已在本机保存' : '请导出备份'}
        </div>
        <button className="icon" aria-label="使用指南" title="使用指南" onClick={() => open('help')}>
          <CircleHelp />
        </button>
        <button className="secondary" aria-label="打开文件" onClick={() => open('import')}>
          <FileUp />
          <span>打开</span>
        </button>
        <button className="primary" disabled={!sheet} aria-label="导出方案" onClick={() => open('export')}>
          <Download />
          <span>导出方案</span>
          <ChevronDown size={14} />
        </button>
      </header>
      <main>
        {drawer && <button className="mask" aria-label="收起清单" onClick={() => show(false)} />}
        <aside className={drawer ? 'visible' : ''}>
          <div className="mobile-actions">
            <button className="icon" title="撤销" disabled={!undo} onClick={() => jump(-1)}>
              <Undo2 />
            </button>
            <button className="icon" title="重做" disabled={!redo} onClick={() => jump(1)}>
              <Redo2 />
            </button>
            <button className="primary" onClick={() => show(false)}>
              查看排版
              <ChevronRight />
            </button>
          </div>
          <Editor
            job={job}
            edit={edit}
            active={piece?.id}
            inspect={inspect}
            hover={highlight}
            open={open}
            error={error}
          />
        </aside>
        <section className="workspace" inert={drawer}>
          <div className="tools">
            <button className="editMobile secondary" onClick={() => show(true)}>
              <PanelLeft />
              清单
            </button>
            <div className="tabs">
              {currentView('plan', '排版图', LayoutPanelTop)}
              {currentView('split', '拆件', Box)}
              {currentView('play', '逐刀回放', Scissors)}
            </div>
            <span className="spacer" />
            <div className="tools-right">
              <button
                className="icon"
                title="切换木纹"
                aria-label="木纹"
                aria-pressed={grainOn}
                onClick={() => texture(!grainOn)}
              >
                <Waves />
              </button>
              <div className="divide" />
              <button
                className="icon"
                title="缩小"
                aria-label="缩小"
                disabled={zoom <= 0.5}
                onClick={() => magnify(zoom - 0.25)}
              >
                <Minus />
              </button>
              <button className="zoom" title="还原比例" onClick={() => magnify(1)}>
                {Math.round(zoom * 100)}%
              </button>
              <button
                className="icon"
                title="放大"
                aria-label="放大"
                disabled={zoom >= 3}
                onClick={() => magnify(zoom + 0.25)}
              >
                <Plus />
              </button>
              <button
                className="icon"
                title="适应画布"
                aria-label="适应画布"
                onClick={() => {
                  magnify(1)
                  rotate(22)
                }}
              >
                <Focus />
              </button>
            </div>
          </div>
          {sheet && valid && plan && stats ? (
            <div className="desk">
              <div className="caption">
                <span>第 {index + 1} 张</span> <i /> {sheet.pieces.length} 件 <i /> 本张利用率{' '}
                {pct(sheet.pieces.reduce((v, p) => v + area(p), 0) / area(valid))}
                <span className="spacer" />
                <span className="verified">
                  <BadgeCheck />
                  已逐刀校验
                </span>
              </div>
              <Board
                {...{
                  job: valid,
                  sheet,
                  view,
                  stage,
                  zoom,
                  angle,
                  pick,
                  selected,
                  hover: sheet.pieces.some((p) => p.id === hover) ? hover : undefined,
                  grainOn,
                }}
              />
              {view === 'play' ? (
                <Playback
                  {...{ sheet, stage, running }}
                  steps={() => open('steps')}
                  set={stageAt}
                  toggle={() => {
                    if (stage >= sheet.cuts.length) progress(0)
                    play(!running)
                  }}
                />
              ) : (
                <div className="below">
                  {selected ? (
                    <div className="detail" aria-live="polite">
                      <b>
                        {part && piece
                          ? code(job.parts.indexOf(part)) + piece.copy + ' ' + part.name
                          : '余料'}
                      </b>
                      <span>
                        {dim(selected)} mm{piece?.rotated ? ' · 已转 90°' : ''}
                      </span>
                      <span>
                        X {selected.x}　Y {selected.y}
                      </span>
                      <button className="icon" title="取消选中" onClick={() => pick(undefined)}>
                        <X />
                      </button>
                    </div>
                  ) : view === 'split' ? (
                    <label className="rotate">
                      <Rotate3D />
                      观察角度
                      <input
                        type="range"
                        min="0"
                        max="80"
                        value={angle}
                        onChange={(e) => rotate(+e.target.value)}
                      />
                      {angle}°
                    </label>
                  ) : (
                    <div className="legend">
                      <span className="hatch" />
                      余料
                      <span className="kerf" />
                      锯缝与修边<span>↻</span>已旋转 <i /> 单位 mm
                    </div>
                  )}
                </div>
              )}
              <div className="ribbon">
                <div ref={strip} className="strip">
                  {plan.sheets.map((s, i) => (
                    <button
                      className="thumb"
                      aria-label={'第' + (i + 1) + '张原板'}
                      aria-pressed={index === i}
                      key={i}
                      onClick={() => choose(i)}
                    >
                      <Thumbnail job={valid} sheet={s} />第 {i + 1} 张
                    </button>
                  ))}
                </div>
                <button className="secondary waste" onClick={() => open('waste')}>
                  <Grid2X2 />
                  余料明细
                </button>
              </div>
              <footer data-testid="stats">
                <div className="metric featured">
                  <small>总利用率</small>
                  <strong>{pct(stats.efficiency)}</strong>
                </div>
                <div className="metric">
                  <small>原板用量</small>
                  <strong>
                    {stats.sheets} <em>张</em>
                  </strong>
                </div>
                <div className="metric">
                  <small>成品件数</small>
                  <strong>
                    {stats.pieces} <em>件</em>
                  </strong>
                </div>
                <div className="metric">
                  <small>切割次数</small>
                  <strong>
                    {stats.cuts} <em>刀</em>
                  </strong>
                </div>
                <button
                  aria-label={badge === '方案对比' ? badge : '方案对比 ' + badge}
                  onClick={() => open('compare')}
                  className="compare"
                >
                  <ChartNoAxesColumn />
                  <span>
                    {badge !== '方案对比' && <small>方案对比</small>}
                    {badge}
                  </span>
                  <ChevronRight />
                </button>
              </footer>
            </div>
          ) : (
            <div className="empty" role="status">
              {error ? (
                <>
                  <AlertCircle />
                  <b>需要调整清单</b>
                  <p>{error}</p>
                  <button className="primary editMobile" onClick={() => show(true)}>
                    调整清单
                  </button>
                  {undo && (
                    <button className="secondary" onClick={() => jump(-1)}>
                      撤销上一步
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Layers />
                  正在排版并校验…
                </>
              )}
            </div>
          )}
        </section>
      </main>
      {modal && (
        <Dialogs
          key={modal}
          {...{
            modal,
            load,
            plans: choices,
            labels: names,
            mode,
            index,
            switchTo,
            go,
            eligible: eligible && !more,
            selectExtra,
          }}
          job={valid ?? job}
          close={() => open(undefined)}
        />
      )}
      {valid && plan && <PrintSheets job={valid} plan={plan} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
