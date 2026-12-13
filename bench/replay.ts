import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cases } from './cases'
import { check, digest, evaluate } from './evaluate'

// Re-run both suites without changing the archived timing measurements.
for (const group of ['full', 'confirm']) {
  const { fingerprint } = JSON.parse(
    readFileSync(new URL('./results/' + group + '.json', import.meta.url), 'utf8'),
  )
  const rows = cases(false, group === 'confirm').map(evaluate)
  assert.deepEqual(check(rows, false), [])
  const actual = digest(
    rows.map((r) => [r.id, r.inputSha256, r.reference?.sha256, r.candidate?.sha256, r.optimum]),
  )
  assert.equal(actual, fingerprint, group + ' changed. Compare results before updating the release.')
  console.log(group, rows.length, actual)
}
