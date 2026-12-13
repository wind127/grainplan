import { validPairs, type Pair, type Row } from './evaluate'

type Engine = 'reference' | 'candidate'
const pct = (value: number) => (100 * value).toFixed(2) + '%'
const sum = (rows: Pair[], key: (r: Pair) => number) => rows.reduce((n, r) => n + key(r), 0)

function stats(rows: Pair[], engine: Engine) {
  const times = rows.map(r => r[engine].ms).sort((a, b) => a - b)
  const percentile = (q: number) => times[Math.ceil(times.length * q) - 1] ?? 0
  return {
    sheets: sum(rows, r => r[engine].sheets), cuts: sum(rows, r => r[engine].cuts),
    utilisation: sum(rows, r => r.productArea) / sum(rows, r => r.boardArea * r[engine].sheets),
    p50: percentile(0.5), p95: percentile(0.95), max: percentile(1),
    optimal: rows.filter(r => r[engine].sheets === r.optimum).length
  }
}

function summary(name: string, data: Row[]) {
  const rows = validPairs(data)
  const reference = stats(rows, 'reference')
  const candidate = stats(rows, 'candidate')
  const saved = reference.sheets - candidate.sheets
  return {
    name, orders: data.length, pairs: rows.length, parts: sum(rows, r => r.parts),
    failures: data.filter(r => r.errors.length > 0).length,
    optimumCases: rows.filter(r => r.optimum !== null).length,
    better: rows.filter(r => r.candidate.sheets < r.reference.sheets).length,
    worse: rows.filter(r => r.candidate.sheets > r.reference.sheets).length,
    extraCuts: rows.filter(r => r.candidate.cuts > r.reference.cuts).length,
    saved, savedRatio: saved / reference.sheets,
    reference, candidate
  }
}

export function summarize(rows: Row[], mode: "dev" | "full" | "confirm") {
  const groups = [...new Set(rows.map(r => r.group))]
  const conventional = rows.filter(r => r.group === 'Dev' || r.group === 'Blind')
  const families = [...new Set(conventional.map(r => r.kind))]
  return {
    mode,
    env: { node: process.version, platform: process.platform, arch: process.arch },
    total: summary('合计', rows),
    groups: groups.map(g => summary(g, rows.filter(r => r.group === g))),
    families: families.map(kind => summary(kind, conventional.filter(r => r.kind === kind)))
  }
}
type Report = ReturnType<typeof summarize>
type Stats = Report['total']

function boardTable(items: Stats[]): string[] {
  return [
    '| 分组 | 可比 / 总单 | 用板（张） | 节板率 | 省板 / 平 / 增板 | 刀数 | 利用率 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...items.map(({ name, orders, pairs, savedRatio, better, worse, reference: b, candidate: a }) =>
      `| ${name} | ${pairs} / ${orders} | ${b.sheets} → ${a.sheets} | ${pairs ? pct(savedRatio) : '—'} | ${better} / ${pairs - better - worse} / ${worse} | ${b.cuts} → ${a.cuts} | ${pairs ? pct(b.utilisation) + ' → ' + pct(a.utilisation) : '—'} |`)
  ]
}

const times = (value: number) => value.toFixed(3)
const order = (r: Pair) => `${r.id}（${r.kind}，${r.parts} 件）`

function extremes(all: Row[]): string[] {
  const pairs = validPairs(all)
  const rows = pairs.filter(r => r.group === 'Dev' || r.group === 'Blind')
  if (!rows.length) return []
  const max = (data: Pair[], f: (r: Pair) => number) => data.reduce((a, b) => f(a) > f(b) ? a : b)
  const loss = max(rows, r => r.candidate.sheets - r.reference.sheets)
  const gain = max(rows, r => r.reference.sheets - r.candidate.sheets)
  const cuts = max(rows, r => r.candidate.cuts - r.reference.cuts)
  const worst = max(rows, r => -r.productArea / (r.boardArea * r.candidate.sheets))
  const slow = max(pairs, r => r.candidate.ms)
  const misses = pairs.filter(r => r.optimum !== null && r.optimum !== r.candidate.sheets)
  return [
    '## 极端样本',
    '',
    `- 常规订单最不利板数差的一个样本为 ${order(loss)}，${loss.reference.sheets} → ${loss.candidate.sheets} 张。`,
    `- 常规订单节板最多的一个样本为 ${order(gain)}，${gain.reference.sheets} → ${gain.candidate.sheets} 张。`,
    `- 常规订单刀数差值最大的是 ${order(cuts)}，${cuts.reference.cuts} → ${cuts.candidate.cuts} 刀，${cuts.reference.sheets} → ${cuts.candidate.sheets} 张。`,
    `- 常规订单优化后最低利用率为 ${pct(worst.productArea / (worst.boardArea * worst.candidate.sheets))}，对应 ${order(worst)}。`,
    `- 本轮全样本优化器最慢的是 ${order(slow)}，用时 ${times(slow.candidate.ms)} ms。`,
    ...(misses.length ? ['- 微型样本未达最优的编号为 ' + misses.map(r => r.id).join('、') + '。'] : []),
    ''
  ]
}

export function markdown(report: Report, rows: Row[], errors: string[]) {
  const { total, env, groups, families } = report
  const { reference: b, candidate: a } = total
  const dev = report.mode === 'dev'
  const confirm = report.mode === 'confirm'
  const blind = groups.find(g => g.name === 'Blind')
  return [
    `# 寸木排版评测 · ${dev ? '开发集' : confirm ? '独立确认样本' : '完整样本'}`,
    '',
    errors.length ? '**未通过**' : `**${dev ? '开发集通过，尚未检验留出样本' : '通过全部预注册门槛'}**`,
    '',
    ...errors.map(e => '- ' + e),
    `共有 ${total.orders} 单，其中 ${total.pairs} 单可比较，合计 ${total.parts} 件。回放、重跑、输入保护及用板与刀数检查合计 ${total.failures} 单异常。`,
    '',
    `微型样本中，优化器用板达到独立穷举最优的有 **${a.optimal} / ${total.optimumCases}** 单，基线命中 ${b.optimal} 单。微型检验只覆盖至多 7 件的小整数模型，无法据此推断大单最优。`,
    '',
    ...(blind ? [`常规留出样本共 ${blind.orders} 单，合计节省 **${blind.saved} 张**，节板率 **${pct(blind.savedRatio)}**，其中 ${blind.better} 单用板更少，${blind.worse} 单用板更多。`, ''] : []),
    '## 基线 → 优化器',
    '',
    ...boardTable([...groups, total]),
    '',
    `全部可比订单中有 ${total.extraCuts} 单刀数增加。优先减少板数，其次减少刀数。利用率按成品总面积除以原板总面积计算，包含锯缝与修边损失。边界集含单笔 300 张整板等压力样本，合计利用率受特大尺寸原板影响。`,
    '',
    '### 常规订单按类型汇总',
    '',
    ...boardTable(families),
    '',
    '## 求解耗时',
    '',
    `运行环境为 Node ${env.node}，${env.platform} / ${env.arch}。下表单位为毫秒，采用最近秩分位数。每次只记录首遍调用，耗时仅供参考。`,
    '',
    '| 分组 | 基线 P50 | 基线 P95 | 基线最大 | 优化 P50 | 优化 P95 | 优化最大 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...[...groups, total].map(({ name, reference, candidate }) =>
      `| ${name} | ${[reference.p50, reference.p95, reference.max, candidate.p50, candidate.p95, candidate.max].map(times).join(' | ')} |`),
    '',
    ...extremes(rows),
    ...(total.failures ? ['## 异常记录', '', ...rows.filter(r => r.errors.length).map(r => `- ${r.id}  ${r.errors.join('，')}`), ''] : []),
    `查看[逐单 JSON](${report.mode}.json) 与[评测协议](../../docs/evaluation.md)。运行 \`npm run bench${dev ? ' dev' : confirm ? ' confirm' : ''}\` 重测，运行 \`npm run bench case ${confirm ? 'confirm ' : ''}Dev-001\` 导出单个订单与方案。`,
    ''
  ].join('\n')
}
