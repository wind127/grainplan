import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const channel = process.env.GRAINPLAN_BROWSER ?? (process.platform === 'win32' ? 'msedge' : undefined)
const browser = await chromium.launch({ headless: true, channel })
const engine = await readFile('node_modules/axe-core/axe.min.js', 'utf8')
const issues = []
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1366, height: 768 } })
  const scan = async (label) => {
    const report = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
      return result.violations.map((i) => [
        i.id,
        i.impact,
        i.nodes.length,
        i.nodes.map((n) => n.target).slice(0, 6),
        i.nodes[0].failureSummary,
      ])
    })
    console.log(label, report)
    issues.push(...report)
  }
  await page.goto(pathToFileURL('release/Grainplan.html').href)
  await page.getByTestId('stats').waitFor()
  await page.addScriptTag({ content: engine })
  await scan('排版图')
  await page.getByRole('button', { name: '逐刀回放' }).click()
  await scan('回放')
  await page.getByRole('button', { name: /^方案对比/ }).click()
  await scan('对比框')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '清单', exact: true }).click()
  await scan('移动清单')
  await page.goto(pathToFileURL('release/Benchmark.html').href)
  await page.addScriptTag({ content: engine })
  await scan('评测页')
} finally {
  await browser.close()
}
assert.equal(issues.length, 0, 'axe-core violations')
