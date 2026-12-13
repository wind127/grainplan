import type { Job } from './types'
import { solve, baseline } from './solver'
import { rescue } from './rescue'
import { audit } from './audit'

self.onmessage = ({
  data: { job, index, deep },
}: MessageEvent<{ job: Job; index?: number; deep?: boolean }>) => {
  try {
    if (deep) {
      const single = rescue(job)
      if (single && audit(job, single).length) throw new Error('补搜方案未通过逐刀校验。')
      self.postMessage({ single })
      return
    }
    const plans = index === undefined ? [solve(job), baseline(job)] : [solve(job)]
    for (const p of plans) {
      const issues = audit(job, p)
      if (issues.length) throw new Error('方案未通过校验。' + issues[0])
    }
    self.postMessage({ plans, index })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
