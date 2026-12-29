import { tr } from './language'
import { useRef, useState, useLayoutEffect } from 'react'
import type { Job, Sheet, Placement, Rect } from './types'
import { afterCuts, code, color, dim } from './metrics'
import { grain } from './grain'

export type View = 'plan' | 'split' | 'play'
type Props = {
  job: Job
  sheet: Sheet
  view: View
  stage: number
  zoom: number
  angle: number
  pick: (r: Rect | undefined) => void
  selected?: Rect
  hover?: string
  grainOn: boolean
}
const equal = (r: Rect, s?: Rect) => s && r.x === s.x && r.y === s.y && r.w === s.w && r.h === s.h
const isPart = (r: Rect): r is Placement => 'id' in r
const box = (r: Rect) => ({ x: r.x, y: r.y, width: r.w, height: r.h })
function Ruler({
  x,
  y,
  span,
  value,
  vertical = false,
}: {
  x: number
  y: number
  span: number
  value: number
  vertical?: boolean
}) {
  if (span < 65) return null
  const mid = span / 2
  const gap = String(value).length * 4 + 7
  return (
    <g
      transform={'translate(' + x + ' ' + y + ') rotate(' + (vertical ? -90 : 0) + ')'}
      fill="#30453f"
      fontSize={12.5}
      fontWeight="600"
      letterSpacing="0.02em"
    >
      <path
        d={
          'M0 -6v13M' +
          span +
          ' -6v13M0 0H' +
          (mid - gap) +
          'M' +
          (mid + gap) +
          ' 0H' +
          span +
          ' M-3.5 3.5l7 -7M' +
          (span - 3.5) +
          ' 3.5l7 -7'
        }
        stroke="#7b8e87"
        strokeWidth="1"
        fill="none"
      />
      <text x={mid} y={4.2} textAnchor="middle">
        {value}
      </text>
    </g>
  )
}

function Label({ r, p, name, idx, split }: { r: Rect; p: Rect; name: string; idx: number; split: boolean }) {
  const turn = r.h > r.w * 1.62
  const w = (turn ? r.h : r.w) - 10,
    h = (turn ? r.w : r.h) - 5
  if (w < 24 || h < 14) return null
  const piece = isPart(p)
  const tag = piece ? code(idx) + p.copy : tr('余料', 'Offcut')
  const dims = dim(p)
  const full = piece && h >= 40 && w > 80
  const font = Math.min(17, Math.max(11, Math.min(w / 7, h / 4)))
  const small = Math.min(14, font - 0.5)
  const room = Math.floor(w / font - 0.68 * tag.length - 1.7)
  const chars = Array.from(name)
  const short = chars.length <= room ? name : chars.slice(0, room - 1).join('') + '…'
  const title = full && room >= 2 ? tag + '  ' + short : tag
  const caption = w > dims.length * small * 0.59 && h >= 42
  if ((!piece && !caption) || w < tag.length * font * 0.7) return null
  const id = 'b' + p.x + '-' + p.y
  return (
    <g
      transform={
        'translate(' + (r.x + r.w / 2) + ' ' + (r.y + r.h / 2) + ') rotate(' + (turn ? -90 : 0) + ')'
      }
      textAnchor="middle"
      pointerEvents="none"
      fill={piece ? '#1b302b' : '#4e625b'}
    >
      <clipPath id={id}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} />
      </clipPath>
      <g clipPath={'url(#' + id + ')'}>
        <text y={caption ? -4.5 : font * 0.34} fontWeight={piece ? 650 : 500} fontSize={font}>
          {title}{' '}
        </text>
        {caption && (
          <text y={small * 1.24} fontWeight={500} fontSize={small} opacity=".84">
            {dims}
          </text>
        )}
      </g>
      {piece && p.rotated && !split && h > 58 && w > 88 && (
        <text x={w / 2 - 12} y={-h / 2 + 16} fontSize={16}>
          ↻
        </text>
      )}
    </g>
  )
}

export function Board({ job, sheet, view, stage, zoom, angle, pick, selected, hover, grainOn }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [size, set] = useState([800, 520])
  const [pan, move] = useState([0, 0])
  const drag = useRef<number[]>([])
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) =>
      set([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]),
    )
    watch.observe(container.current!)
    return () => watch.disconnect()
  }, [])
  useLayoutEffect(() => {
    move([0, 0])
  }, [job, sheet, view, zoom, size])
  const [width, height] = size
  const split = view === 'split',
    play = view === 'play'
  const cut = play ? sheet.cuts[stage] : undefined
  const spin = (angle * Math.PI) / 180
  const a = split ? Math.cos(spin) : 1,
    b = split ? Math.sin(spin) * 0.64 : 0
  const c = split ? -Math.sin(spin) : 0,
    d = split ? Math.cos(spin) * 0.64 : 1
  const away = split ? 1.11 : 1
  const nw = (job.w * a - job.h * c) * away,
    nh = (job.w * b + job.h * d) * away
  const margin = width < 520 ? 47 : 96
  const scale =
    Math.max(0.001, Math.min((width - margin) / nw, (height - (width < 520 ? 59 : 82)) / nh)) * zoom
  const W = job.w * scale,
    H = job.h * scale
  const dx = (width - nw * scale) / 2 + (split ? 0 : width < 520 ? 10 : 13) + pan[0]
  const dy = (height - nh * scale) / 2 + (split ? -5 : 10) + pan[1]
  const matrix = 'matrix(' + [a, b, c, d, dx - job.h * c * scale * away, dy].join(' ') + ')'
  const map = (r: Rect): Rect => ({
    x: r.x * scale * away,
    y: r.y * scale * away,
    w: r.w * scale,
    h: r.h * scale,
  })
  const active = selected && sheet.pieces.find((p) => equal(p, selected))
  const list: Rect[] = [...sheet.pieces, ...sheet.waste]
  const shown = split
    ? [...sheet.pieces].sort((p, q) => (p.y - q.y) * d + (p.x - q.x) * b)
    : cut
      ? afterCuts(job, sheet.cuts, stage).map((r) => list.find((p) => equal(p, r)) ?? r)
      : list
  const z = Math.max(3, Math.min(13, scale * 22))
  const target = cut ? map(cut) : undefined
  const vertical = cut?.axis === 'x',
    pos = (cut?.at || 0) * scale
  const line = target
    ? vertical
      ? 'M' + pos + ' ' + target.y + 'v' + target.h
      : 'M' + target.x + ' ' + pos + 'h' + target.w
    : ''
  const dragMode = zoom > 1
  return (
    <div className="board" ref={container}>
      <svg
        width="100%"
        height="100%"
        data-testid="drawing"
        aria-label={tr('当前原板排版图', 'Current sheet layout')}
        style={{ touchAction: dragMode ? 'none' : 'pan-y', cursor: dragMode ? 'grab' : 'default' }}
        onPointerDown={(e) => {
          drag.current = [e.clientX, e.clientY, ...pan, 0]
        }}
        onPointerMove={(e) => {
          const [x, y, l, t] = drag.current
          if (!dragMode || x == null || !e.buttons) return
          if (Math.hypot(e.clientX - x, e.clientY - y) > 4) {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current[4] = 1
            const clamp = (v: number, m: number) => Math.max(-m, Math.min(v, m))
            move([clamp(l + e.clientX - x, (nw * scale) / 2), clamp(t + e.clientY - y, (nh * scale) / 2)])
          }
        }}
        onPointerUp={() => {
          drag.current = [NaN, NaN, 0, 0, drag.current[4]]
        }}
        onPointerCancel={() => {
          drag.current = []
        }}
        onClick={() => {
          if (!drag.current[4]) pick(undefined)
        }}
      >
        <defs>
          <pattern id="waste" patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" fill="#e7ebe7" />
            <path d="M-2 2l4 -4M0 8l8 -8M6 10l4 -4" stroke="#bbc5be" strokeWidth="1.1" />
          </pattern>
          <pattern id="grain" width={1024} height={512} patternUnits="userSpaceOnUse">
            {grainOn && <image href={grain()} width={1024} height={512} />}
          </pattern>
          <linearGradient id="glaze" x2=".3" y2="1">
            <stop stopColor="white" stopOpacity=".22" />
            <stop offset="1" stopColor="#603519" stopOpacity=".06" />
          </linearGradient>
        </defs>
        {!split && (
          <g>
            <Ruler span={W} value={job.w} x={dx} y={dy - (width < 520 ? 17 : 25)} />
            <Ruler span={H} value={job.h} x={dx - (width < 520 ? 16 : 26)} y={dy + H} vertical />
          </g>
        )}
        <g transform={matrix} className={split ? 'raised' : 'surface'}>
          {!split && <rect width={W} height={H} fill="#fcfcfa" stroke="#485e56" strokeWidth={1.25} />}
          {shown.map((p) => {
            const piece = isPart(p)
            const remnant = !piece && sheet.waste.some((m) => equal(p, m))
            const idx = piece ? job.parts.findIndex((m) => m.id === p.id) : -1
            const name = piece
              ? job.parts[idx].name
              : remnant
                ? tr('余料', 'Offcut')
                : tr('待切块', 'Uncut piece')
            const r = map(p)
            const base = piece ? color(idx) : remnant ? 'url(#waste)' : equal(p, cut) ? '#f2d5a4' : '#d3ded7'
            const match = hover ? piece && p.id === hover : !!equal(p, selected)
            const select = () => pick(equal(p, selected) ? undefined : p)
            const title =
              (piece ? code(idx) + p.copy + '  ' : '') +
              name +
              '  ' +
              dim(p) +
              ' mm' +
              (piece && p.rotated ? tr('  已转 90°', ' · Rotated 90°') : '')
            const yz = (z * a) / (a * d - b * c),
              xz = (-z * c) / (a * d - b * c)
            const edge =
              'M' +
              r.x +
              ' ' +
              (r.y + r.h) +
              'h' +
              r.w +
              'v' +
              -r.h +
              'l' +
              xz +
              ' ' +
              yz +
              'v' +
              r.h +
              'h' +
              -r.w +
              'Z'
            return (
              <g
                key={p.x + ',' + p.y}
                data-part={piece ? p.id : undefined}
                aria-label={title}
                className={cut ? '' : 'target'}
                role={cut ? undefined : 'button'}
                tabIndex={cut ? undefined : 0}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!cut && !drag.current[4]) select()
                }}
                onKeyDown={(e) => {
                  if (!cut && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    select()
                  }
                }}
                opacity={(hover || active) && !match ? 0.53 : 1}
                transform={split && match ? 'translate(' + -xz * 2 + ' ' + -yz * 2 + ')' : undefined}
              >
                <title aria-hidden="true">{title}</title>
                {split && (
                  <>
                    <path d={edge} fill="#987149" stroke="#72553b" strokeWidth=".85" />
                    <path
                      d={'M' + r.x + ' ' + (r.y + r.h) + 'h' + r.w + 'l' + xz + ' ' + yz + 'h' + -r.w + 'Z'}
                      fill="#cba577"
                    />
                  </>
                )}
                <rect {...box(r)} fill={base} />
                {!remnant && (
                  <>
                    <rect {...box(r)} fill="url(#glaze)" />
                    <rect {...box(r)} fill="url(#grain)" opacity=".56" />
                  </>
                )}
                {(piece || remnant) && <Label name={name} idx={idx} {...{ r, p, split }} />}
                {!piece &&
                  !remnant &&
                  r.h > 36 &&
                  r.w > 106 &&
                  (() => {
                    const activeCut = equal(p, cut)
                    let lx = r.x + r.w / 2
                    let ly = r.y + r.h / 2
                    if (activeCut) {
                      if (!vertical && Math.abs(pos - ly) < 22) {
                        const top = pos - r.y
                        const bottom = r.y + r.h - pos
                        ly = top >= bottom ? r.y + top / 2 : pos + bottom / 2
                      } else if (vertical && Math.abs(pos - lx) < 56) {
                        const left = pos - r.x
                        const right = r.x + r.w - pos
                        if (Math.max(left, right) >= 92) {
                          lx = left >= right ? r.x + left / 2 : pos + right / 2
                        }
                      }
                    }
                    const text = dim(p)
                    const pillW = text.length * 8.4 + 18
                    return (
                      <g pointerEvents="none">
                        {activeCut && (
                          <rect
                            x={lx - pillW / 2}
                            y={ly - 12}
                            width={pillW}
                            height={24}
                            rx={5}
                            fill="#fffdf8eb"
                            stroke="#c98e5480"
                            strokeWidth={1}
                          />
                        )}
                        <text
                          x={lx}
                          y={ly + 4.8}
                          fill={activeCut ? '#4b311e' : '#354842'}
                          fontSize="13.5"
                          fontWeight="600"
                          textAnchor="middle"
                        >
                          {text}
                        </text>
                      </g>
                    )
                  })()}
                <rect
                  className="edge"
                  {...box(r)}
                  fill="transparent"
                  stroke={match ? '#0f5643' : '#2d413994'}
                  strokeWidth={match ? 2.8 : 1}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )
          })}
          {target && (
            <g pointerEvents="none">
              <rect {...box(target)} fill="none" stroke="#c84317" strokeWidth={2} />
              <path d={line} stroke="white" strokeWidth={5.5} />
              <path
                data-testid="cut-line"
                d={line}
                stroke="#c84317"
                strokeWidth={3.2}
                strokeDasharray="9 4.5"
              />
              <circle
                cx={vertical ? pos : target.x}
                cy={vertical ? target.y : pos}
                r={4.8}
                fill="#c84317"
                stroke="white"
                strokeWidth={2}
              />
            </g>
          )}
        </g>
      </svg>
    </div>
  )
}

export function Thumbnail({ job, sheet }: { job: Job; sheet: Sheet }) {
  return (
    <svg viewBox={'0 0 ' + job.w + ' ' + job.h} width="50" height="30" aria-hidden="true">
      <rect width={job.w} height={job.h} fill="#e6ece8" stroke="#6c7f77" vectorEffect="non-scaling-stroke" />
      {sheet.pieces.map((p) => (
        <rect
          key={p.x + ',' + p.y}
          x={p.x}
          y={p.y}
          width={p.w}
          height={p.h}
          fill={color(job.parts.findIndex((m) => m.id === p.id))}
          stroke="#2f443c70"
          strokeWidth=".65"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}
