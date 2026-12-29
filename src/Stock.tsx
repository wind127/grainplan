import { tr, getLanguage } from './language'
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Job, Plan } from './types'
import { parseJob } from './io'
import { pct, summary } from './metrics'
import { launch } from './launch'

const sizes = [
  [2440, 1220],
  [2400, 1200],
  [2800, 2070],
  [3050, 1525],
  [1830, 915],
  [1220, 610],
]

export function Stock({ job, load }: { job: Job; load: (j: Job) => void }) {
  const options = useMemo(() => {
    const entries = [[job.w, job.h], ...sizes, [job.h, job.w]]
    return entries
      .filter(
        ([w, h], i) =>
          Number.isFinite(w + h) &&
          w > 0 &&
          h > 0 &&
          entries.findIndex((s) => s[0] === w && s[1] === h) === i,
      )
      .map(([w, h]) => {
        const next = { ...job, w, h }
        try {
          return { next, valid: parseJob(next) }
        } catch (e) {
          return { next, error: (e as Error).message }
        }
      })
  }, [job])
  const [plans, set] = useState<Map<number, Plan>>(new Map())
  const [failure, failed] = useState(false)
  useEffect(() => {
    let task: ReturnType<typeof launch>
    try {
      task = launch()
      task.worker.onerror = () => failed(true)
      task.worker.onmessage = ({ data }) => {
        if (data.error) failed(true)
        else set((old) => new Map(old).set(data.index, data.plans[0]))
      }
      options.forEach(({ valid }, index) => {
        if (valid) task.worker.postMessage({ job: valid, index, language: getLanguage() })
      })
    } catch {
      failed(true)
    }
    return () => task?.stop()
  }, [options])
  const summaryRows = options.map(({ next }, i) => (plans.has(i) ? summary(next, plans.get(i)!) : undefined))
  const best = Math.min(...summaryRows.map((s) => s?.gross ?? Infinity))
  const ready = options.every((v, i) => v.error || plans.has(i))
  return (
    <>
      <p>
        {tr(
          '分别用每种原板排一次，锯缝、修边与零件保持不变。点选尺寸即可应用。',
          'Compare sheets with the same kerf, trim and parts. Choose a size to apply it.',
        )}
      </p>
      {options.map(({ next, error }, i) => {
        const s = summaryRows[i]
        const match = job.w === next.w && job.h === next.h
        return (
          <button
            key={i}
            disabled={!!error}
            title={error}
            className={'option trial ' + (match ? 'current' : '')}
            onClick={() => load(next)}
          >
            <div>
              <strong>
                {next.w} × {next.h}
                {match ? tr(' · 当前', ' · Current') : ''}
              </strong>
              <small>
                {s
                  ? (s.gross / 1e6).toFixed(2) +
                    tr(' m² 原板', ' m² stock') +
                    (ready && best === s.gross ? tr(' · 总面积最小', ' · Least area') : '')
                  : error
                    ? tr('尺寸不可用', 'Size unavailable')
                    : ' '}
              </small>
            </div>
            <span>
              {s
                ? s.sheets + tr(' 张　', s.sheets === 1 ? ' sheet · ' : ' sheets · ') + pct(s.efficiency)
                : error
                  ? tr('放不下或输入无效', 'Does not fit or invalid input')
                  : failure
                    ? tr('未能试算', 'Could not compare')
                    : tr('试算中…', 'Calculating…')}
            </span>
            <ChevronRight />
          </button>
        )
      })}
      <p>
        {tr(
          '面积按整张原板计，使用智能排版的结果。不同规格可用同单价时按张数比较，按面积计价时看总面积。',
          'Areas include full sheets in the optimized layout. Compare sheet counts when prices match, or total area when priced by area.',
        )}
      </p>
    </>
  )
}
