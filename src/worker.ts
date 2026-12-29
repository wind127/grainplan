import { tr, setLanguage, type Language } from './language'
import type { Job } from './types'
import { solve, baseline } from './solver'
import { rescue } from './rescue'
import { audit } from './audit'

self.onmessage = ({
  data: { job, index, deep, language = 'zh' },
}: MessageEvent<{ job: Job; language?: Language; index?: number; deep?: boolean }>) => {
  setLanguage(language)
  try {
    if (deep) {
      const single = rescue(job)
      if (single && audit(job, single).length)
        throw new Error(tr('补搜方案未通过逐刀校验。', 'The single-sheet plan failed the cut checks.'))
      self.postMessage({ single })
      return
    }
    const plans = index === undefined ? [solve(job), baseline(job)] : [solve(job)]
    for (const p of plans) {
      const issues = audit(job, p)
      if (issues.length) throw new Error(tr('方案未通过校验。', 'Layout check failed. ') + issues[0])
    }
    self.postMessage({ plans, index })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
