import { tr, getLanguage } from './language'
import { useEffect, useMemo, useRef, useState } from 'react'
import { parseJob } from './io'
import { sampleJobs, localizedExample } from './samples'
import type { Job, Plan } from './types'

import { launch } from './launch'
const storage = 'grainplan.draft.v1'
const recover = (): { job: Job; original?: string | null } => {
  try {
    const value = localStorage.getItem(storage)
    return { job: value === null ? sampleJobs()[0] : parseJob(JSON.parse(value)), original: value }
  } catch {
    // Never replace an unreadable draft with the sample on startup.
    return { job: sampleJobs()[0] }
  }
}

export function useJob() {
  const [draft] = useState(recover)
  const original = useRef(draft.original)
  const [history, record] = useState(() => ({ jobs: [draft.job], at: 0, field: '', when: 0 }))
  const { jobs, at } = history
  const language = getLanguage()
  const source = jobs[at]
  const job = useMemo(() => localizedExample(source), [source, language])
  const edit = (data: Job, field = '') =>
    record((old) => {
      const when = Date.now()
      const revise = field && field === old.field && when - old.when < 1100
      const buffer = old.jobs.slice(0, old.at + (revise ? 0 : 1)).slice(-49)
      return { jobs: [...buffer, data], at: buffer.length, field, when }
    })
  const jump = (n: number) =>
    record((old) => ({ ...old, field: '', at: Math.max(0, Math.min(old.jobs.length - 1, old.at + n)) }))
  useEffect(() => {
    const onkey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if (key === 'z' || key === 'y') {
        e.preventDefault()
        jump(key === 'y' || e.shiftKey ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onkey)
    return () => window.removeEventListener('keydown', onkey)
  }, [])
  const checked = useMemo(() => {
    try {
      return { job: parseJob(job) }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }, [job, language])
  type Result = { source: Job; plans?: Plan[]; error?: string; saved?: boolean }
  const [result, finish] = useState<Result>()
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== storage) return
      try {
        // A queued event can predate this tab's most recent successful save.
        if (event.storageArea !== localStorage || localStorage.getItem(storage) === original.current) return
      } catch {
        // We can no longer confirm that the draft is still on disk.
      }
      finish((previous) => (previous?.saved ? { ...previous, saved: false } : previous))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => {
    if (!checked.job) return
    let task: ReturnType<typeof launch> | undefined
    let cancelled = false
    const run = setTimeout(() => {
      try {
        task = launch()
        const { worker } = task
        worker.onmessage = ({ data }) => {
          if (cancelled) return
          let saved = false
          if (!data.error) {
            try {
              if (original.current !== undefined && localStorage.getItem(storage) === original.current) {
                const next = JSON.stringify(checked.job)
                localStorage.setItem(storage, next)
                original.current = next
                saved = true
              }
            } catch {
              /* manual export */
            }
          }
          finish({ ...data, source: job, saved })
          worker?.terminate()
        }
        worker.onerror = () => {
          if (cancelled) return
          finish({
            source: job,
            error: tr(
              '浏览器无法运行排版程序，请用新版 Edge 或 Chrome 打开。',
              'The layout engine could not run. Try a recent version of Edge or Chrome.',
            ),
          })
        }
        worker.postMessage({ job: checked.job, language })
      } catch {
        finish({
          source: job,
          error: tr(
            '无法启动本地计算。请检查浏览器是否允许 Web Worker。',
            'Could not start local calculations. Check that the browser allows Web Workers.',
          ),
        })
      }
    }, 90)
    return () => {
      cancelled = true
      clearTimeout(run)
      task?.stop()
    }
  }, [job, checked])
  const current = result?.source === job ? result : undefined
  const unsavedEdits = jobs.length > 1 && !current?.saved
  useEffect(() => {
    if (!unsavedEdits) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsavedEdits])
  return {
    job,
    edit,
    jump,
    undo: at > 0,
    redo: at < jobs.length - 1,
    valid: checked.job,
    plans: current?.plans,
    saved: current?.saved,
    error: checked.error || current?.error,
  }
}
