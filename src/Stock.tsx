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
        if (valid) task.worker.postMessage({ job: valid, index })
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
      <p>分别用每种原板排一次，锯缝、修边与零件保持不变。点选尺寸即可应用。</p>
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
                {match ? ' · 当前' : ''}
              </strong>
              <small>
                {s
                  ? (s.gross / 1e6).toFixed(2) +
                    ' m² 原板' +
                    (ready && best === s.gross ? ' · 总面积最小' : '')
                  : error
                    ? '尺寸不可用'
                    : ' '}
              </small>
            </div>
            <span>
              {s
                ? s.sheets + ' 张　' + pct(s.efficiency)
                : error
                  ? '放不下或输入无效'
                  : failure
                    ? '未能试算'
                    : '试算中…'}
            </span>
            <ChevronRight />
          </button>
        )
      })}
      <p>面积按整张原板计，使用智能排版的结果。不同规格可用同单价时按张数比较，按面积计价时看总面积。</p>
    </>
  )
}
