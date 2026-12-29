import { tr, getLanguage, setLanguage } from './language'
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
              {tr('第', 'Cut')} {stage + 1} / {total} {tr('刀', '')}
            </strong>
            <span>
              {t.direction} {tr(`· 距当前块${t.edge}边`, `· from the ${t.edge} edge`)} <b>{t.distance} mm</b>
            </span>
            <small>
              {tr('待切', 'Blank')} {dim(cut)}　{tr('原点 (', ' Origin (')}
              {cut.x}, {cut.y})
            </small>
          </>
        ) : (
          <strong>
            {total ? tr('本张已完成', 'Sheet complete') : tr('无需分割', 'No cuts required')} ·{' '}
            {sheet.pieces.length} {tr('件', sheet.pieces.length === 1 ? 'part' : 'parts')}
          </strong>
        )}
        <button
          className="quiet"
          onClick={steps}
          title={tr('切割顺序', 'Cut sequence')}
          aria-label={tr('全部步骤 · 切割顺序', 'All steps · Cut sequence')}
        >
          <ListOrdered />
          <span>{tr('全部步骤', 'All steps')}</span>
        </button>
      </div>
      <div className="timeline">
        <button
          className="icon"
          onClick={() => set(0)}
          aria-label={tr('回到起点', 'Restart')}
          title={tr('回到起点', 'Restart')}
        >
          <SkipBack />
        </button>
        <button
          className="icon"
          disabled={!stage}
          onClick={() => set(stage - 1)}
          aria-label={tr('上一步', 'Previous cut')}
          title={tr('上一步', 'Previous cut')}
        >
          <StepBack />
        </button>
        <button
          className="icon primary"
          onClick={toggle}
          disabled={!total}
          aria-label={running ? tr('暂停', 'Pause') : tr('播放', 'Play')}
        >
          {running ? <Pause /> : <Play />}
        </button>
        <button
          className="icon"
          disabled={stage === total}
          onClick={() => set(stage + 1)}
          aria-label={tr('下一步', 'Next cut')}
          title={tr('下一步', 'Next cut')}
        >
          <StepForward />
        </button>
        <input
          aria-label={tr('已完成刀数', 'Cuts completed')}
          type="range"
          min="0"
          max={total}
          value={stage}
          onChange={(e) => set(+e.target.value)}
        />
        <span>
          {tr('已切', 'Completed')} {stage} {tr('刀', stage === 1 ? 'cut' : 'cuts')}
        </span>
      </div>
    </div>
  )
}

function App() {
  const [lang, chooseLanguage] = useState(getLanguage)
  function toggleLanguage() {
    const next = lang === 'en' ? 'zh' : 'en'
    setLanguage(next)
    chooseLanguage(next)
    try {
      localStorage.setItem('grainplan.language', next)
    } catch {
      // A local file may have no storage. The current session still works.
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = tr('寸木 Grainplan · 板材排版', 'Grainplan · Sheet layout')
  }, [lang])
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
  const labels = modes().slice(0, plans?.length === 3 ? 3 : 2)
  const choices = more && plans ? [...plans, more] : plans
  const names = more ? [...labels, tr('单板补搜', 'Single-sheet search')] : labels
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
        ? tr('有单板解', 'Fits on one sheet')
        : eligible
          ? tr('试试单板补搜', 'Try one sheet')
          : plans?.length === 3
            ? tr('有手工方案', 'Manual plan')
            : save
              ? tr(`比基础少 ${save} 张`, `Saved ${save} ${save === 1 ? 'sheet' : 'sheets'}`)
              : tr('方案对比', 'Compare')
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
          aria-label={tr('修改项目名称 ', 'Rename project ') + job.title}
          title={tr('修改项目名称', 'Rename project')}
          onClick={() => open('rename')}
        >
          <strong>{job.title || tr('新建项目', 'New project')}</strong>
          <Pencil size={14} />
        </button>
        <div className="history">
          <button
            className="icon"
            aria-label={tr('撤销', 'Undo')}
            title={tr('撤销 (Ctrl+Z)', 'Undo (Ctrl+Z)')}
            disabled={!undo}
            onClick={() => jump(-1)}
          >
            <Undo2 />
          </button>
          <button
            className="icon"
            aria-label={tr('重做', 'Redo')}
            title={tr('重做 (Ctrl+Shift+Z)', 'Redo (Ctrl+Shift+Z)')}
            disabled={!redo}
            onClick={() => jump(1)}
          >
            <Redo2 />
          </button>
        </div>
        <div className="spacer" />
        <button
          className="language"
          lang={lang === 'en' ? 'zh-CN' : 'en'}
          aria-label={tr('EN · Switch to English', '中文 · 切换到中文')}
          onClick={toggleLanguage}
        >
          {tr('EN', '中文')}
        </button>
        <div className="save" aria-live="polite">
          {saved && <Check size={14} />}
          {error
            ? tr('未保存', 'Unsaved')
            : !plans
              ? tr('计算中…', 'Working…')
              : saved
                ? tr('已在本机保存', 'Saved locally')
                : tr('请导出备份', 'Export a backup')}
        </div>
        <button
          className="icon"
          aria-label={tr('使用指南', 'User guide')}
          title={tr('使用指南', 'User guide')}
          onClick={() => open('help')}
        >
          <CircleHelp />
        </button>
        <button className="secondary" aria-label={tr('打开文件', 'Open file')} onClick={() => open('import')}>
          <FileUp />
          <span>{tr('打开', 'Open')}</span>
        </button>
        <button
          className="primary"
          disabled={!sheet}
          aria-label={tr('导出方案', 'Export layout')}
          onClick={() => open('export')}
        >
          <Download />
          <span>{tr('导出方案', 'Export')}</span>
          <ChevronDown size={14} />
        </button>
      </header>
      <main>
        {drawer && (
          <button
            className="mask"
            aria-label={tr('收起清单', 'Close parts list')}
            onClick={() => show(false)}
          />
        )}
        <aside className={drawer ? 'visible' : ''}>
          <div className="mobile-actions">
            <button className="icon" title={tr('撤销', 'Undo')} disabled={!undo} onClick={() => jump(-1)}>
              <Undo2 />
            </button>
            <button className="icon" title={tr('重做', 'Redo')} disabled={!redo} onClick={() => jump(1)}>
              <Redo2 />
            </button>
            <button className="primary" onClick={() => show(false)}>
              {tr('查看排版', 'View layout')}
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
              {tr('清单', 'Parts')}
            </button>
            <div className="tabs">
              {currentView('plan', tr('排版图', 'Layout'), LayoutPanelTop)}
              {currentView('split', tr('拆件', 'Exploded'), Box)}
              {currentView('play', tr('逐刀回放', 'Replay'), Scissors)}
            </div>
            <span className="spacer" />
            <div className="tools-right">
              <button
                className="icon"
                title={tr('切换木纹', 'Toggle wood grain')}
                aria-label={tr('木纹', 'Wood grain')}
                aria-pressed={grainOn}
                onClick={() => texture(!grainOn)}
              >
                <Waves />
              </button>
              <div className="divide" />
              <button
                className="icon"
                title={tr('缩小', 'Zoom out')}
                aria-label={tr('缩小', 'Zoom out')}
                disabled={zoom <= 0.5}
                onClick={() => magnify(zoom - 0.25)}
              >
                <Minus />
              </button>
              <button className="zoom" title={tr('还原比例', 'Reset zoom')} onClick={() => magnify(1)}>
                {Math.round(zoom * 100)}%
              </button>
              <button
                className="icon"
                title={tr('放大', 'Zoom in')}
                aria-label={tr('放大', 'Zoom in')}
                disabled={zoom >= 3}
                onClick={() => magnify(zoom + 0.25)}
              >
                <Plus />
              </button>
              <button
                className="icon"
                title={tr('适应画布', 'Fit to view')}
                aria-label={tr('适应画布', 'Fit to view')}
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
                <span>
                  {tr('第', 'Sheet')} {index + 1} {tr('张', '')}
                </span>{' '}
                <i /> {sheet.pieces.length} {tr('件', sheet.pieces.length === 1 ? 'part' : 'parts')} <i />{' '}
                {tr('本张利用率', 'Utilization')}{' '}
                {pct(sheet.pieces.reduce((v, p) => v + area(p), 0) / area(valid))}
                <span className="spacer" />
                <span className="verified">
                  <BadgeCheck />
                  {tr('已逐刀校验', 'Cuts verified')}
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
                          : tr('余料', 'Offcut')}
                      </b>
                      <span>
                        {dim(selected)} mm{piece?.rotated ? tr(' · 已转 90°', ' · Rotated 90°') : ''}
                      </span>
                      <span>
                        X {selected.x}　Y {selected.y}
                      </span>
                      <button
                        className="icon"
                        title={tr('取消选中', 'Deselect')}
                        onClick={() => pick(undefined)}
                      >
                        <X />
                      </button>
                    </div>
                  ) : view === 'split' ? (
                    <label className="rotate">
                      <Rotate3D />
                      {tr('观察角度', 'View angle')}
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
                      {tr('余料', 'Offcut')}
                      <span className="kerf" />
                      {tr('锯缝与修边', 'Kerf & trim')}
                      <span>↻</span>
                      {tr('已旋转', 'Rotated')} <i /> {tr('单位 mm', 'mm')}
                    </div>
                  )}
                </div>
              )}
              <div className="ribbon">
                <div ref={strip} className="strip">
                  {plan.sheets.map((s, i) => (
                    <button
                      className="thumb"
                      aria-label={tr('第', 'Sheet ') + (i + 1) + tr('张原板', '')}
                      aria-pressed={index === i}
                      key={i}
                      onClick={() => choose(i)}
                    >
                      <Thumbnail job={valid} sheet={s} />
                      {tr('第', 'Sheet')} {i + 1} {tr('张', '')}
                    </button>
                  ))}
                </div>
                <button className="secondary waste" onClick={() => open('waste')}>
                  <Grid2X2 />
                  {tr('余料明细', 'Offcuts')}
                </button>
              </div>
              <footer data-testid="stats">
                <div className="metric featured">
                  <small>{tr('总利用率', 'Utilization')}</small>
                  <strong>{pct(stats.efficiency)}</strong>
                </div>
                <div className="metric">
                  <small>{tr('原板用量', 'Sheets')}</small>
                  <strong>
                    {stats.sheets} <em>{tr('张', '')}</em>
                  </strong>
                </div>
                <div className="metric">
                  <small>{tr('成品件数', 'Parts')}</small>
                  <strong>
                    {stats.pieces} <em>{tr('件', '')}</em>
                  </strong>
                </div>
                <div className="metric">
                  <small>{tr('切割次数', 'Cuts')}</small>
                  <strong>
                    {stats.cuts} <em>{tr('刀', '')}</em>
                  </strong>
                </div>
                <button
                  onClick={() => open('compare')}
                  className="compare"
                >
                  <ChartNoAxesColumn />
                  <span>
                    {badge !== tr('方案对比', 'Compare') && <small>{tr('方案对比 ', 'Compare ')}</small>}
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
                  <b>{tr('需要调整清单', 'Check your parts list')}</b>
                  <p>{error}</p>
                  <button className="primary editMobile" onClick={() => show(true)}>
                    {tr('调整清单', 'Edit parts')}
                  </button>
                  {undo && (
                    <button className="secondary" onClick={() => jump(-1)}>
                      {tr('撤销上一步', 'Undo last edit')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Layers />
                  {tr('正在排版并校验…', 'Laying out and checking cuts…')}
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
try {
  if (localStorage.getItem('grainplan.language') === 'en') setLanguage('en')
} catch {
  // Keep the original Chinese default when storage is disabled.
}
createRoot(document.getElementById('root')!).render(<App />)
