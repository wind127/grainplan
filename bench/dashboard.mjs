// Standalone, network-free reader. This command never runs the solver.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tsImport } from 'tsx/esm/api'

const { cases } = await tsImport('./cases.ts', import.meta.url)
const { parseJob } = await tsImport('../src/io.ts', import.meta.url)
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const data = { runs: {}, jobs: {} }
for (const name of ['first', 'full', 'confirm']) {
  const path = new URL('./results/' + name + '.json', import.meta.url)
  if (name === 'confirm' && !existsSync(path)) continue
  const run = JSON.parse(readFileSync(path, 'utf8'))
  const inputs = name === 'confirm' ? 'confirm' : 'original'
  const fingerprint = hash(run.rows.map(r => [r.id, r.inputSha256, r.reference?.sha256, r.candidate?.sha256, r.optimum]))
  if (fingerprint !== run.fingerprint) throw Error(name + ' 结果摘要不符')
  data.jobs[inputs] ??= Object.fromEntries(cases(false, inputs === 'confirm').map(({ id, job }) => {
    parseJob(job)
    return [id, job]
  }))
  for (const row of run.rows) {
    if (hash(data.jobs[inputs][row.id]) !== row.inputSha256) throw Error(name + ' 输入与订单不符 ' + row.id)
    delete row.inputSha256
    if (row.reference) delete row.reference.sha256
    if (row.candidate) delete row.candidate.sha256
  }
  data.runs[name] = { ...run, inputs }
}
const css = `
:root{--pine:#135747;--ink:#183b34;--muted:#526e68;--edge:#dce6e2;--wood:#edc68e;--fog:#edf5f1;--warn:#9d4230}
*{box-sizing:border-box}
body{margin:0;background:#f5f8f7;color:var(--ink);font:14px/1.6 "Segoe UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
header{background:white;border-bottom:1px solid var(--edge)}
main,.nav{max-width:1220px;margin:auto;padding:0 32px}
.nav,.line,.tools{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.nav{padding-block:15px}
.brand{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:700}
.brand small{color:var(--muted);border-left:1px solid var(--edge);font-size:14px;padding-left:13px;font-weight:500}
button,select,input{font:inherit;color:inherit;cursor:pointer;border:1px solid #bacdc6;padding:7px 13px;border-radius:7px;background:white}
button:hover,select:hover{border-color:var(--pine);background:var(--fog)}
button:disabled{opacity:.5;cursor:default}
button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #589280;outline-offset:2px}
button[aria-pressed=true]{background:var(--pine);color:white;border-color:var(--pine)}
nav{display:flex;gap:5px}
nav button{border-color:transparent}
input{cursor:text;width:200px}
main{padding-bottom:38px}
h1,h2,p{margin:0}
h1{font-size:24px;letter-spacing:-.5px}
h2{font-size:17px;margin-bottom:8px}
p,.sub,footer{font-size:13px;color:var(--muted)}
.lead{padding:24px 0 18px}
.lead p{margin-top:5px;max-width:850px}
.tag{display:inline-flex;align-items:center;color:var(--pine);font-size:13px;margin-left:12px;vertical-align:middle;font-weight:500}
.tag:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;margin-right:6px}
.bad{color:var(--warn)}
.good{color:var(--pine);font-weight:650}
section{background:white;border:1px solid var(--edge);border-radius:12px;overflow:hidden;margin-bottom:18px}
.overview,.measure{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
.measure{grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}
article{min-width:0;padding:22px 25px}
article+article{border-left:1px solid var(--edge)}
.board{background:linear-gradient(#edf2f0 1px,transparent 1px),linear-gradient(90deg,#edf2f0 1px,transparent 1px);background-size:23px 23px;background-position:center}
.big{font-size:48px;color:var(--pine);letter-spacing:-1.8px;line-height:1.15;font-weight:700}
.big small{font-size:15px;letter-spacing:0;font-weight:500;margin-left:9px}
.number{display:flex;align-items:baseline;gap:18px;flex-wrap:wrap;margin:10px 0 15px}
.bar{display:grid;grid-template-columns:46px 1fr 68px;align-items:center;gap:12px;margin:10px 0}
.bar b{text-align:right}
.track{height:18px;border-radius:2px;background:#e8efec;overflow:hidden}
.track i{display:block;height:100%;background:var(--pine)}
.wood i{background:repeating-linear-gradient(88deg,transparent 0 17px,#fff6 17px 18px),var(--wood);border:1px solid #d9ad6b}
.strip{display:flex;height:10px;border-radius:3px;overflow:hidden;margin:14px 0 8px}
.strip i{background:var(--pine)}
.strip i+i{background:#d8e3df}
.strip i+i+i{background:var(--warn)}
.line span{font-size:13px}
.tablebox{overflow-x:auto}
table{border-collapse:collapse;font-size:13px;width:100%;white-space:nowrap}
th,td{text-align:right;padding:9px 8px;border-bottom:1px solid #e8eeeb}
th:first-child,td:first-child{text-align:left;padding-left:0}
th:last-child,td:last-child{padding-right:0}
th{font-weight:500;color:var(--muted);font-size:12px}
tbody tr:last-child td{border:0}
tbody tr:hover{background:#f5f9f7}
.drop td{font-size:16px;font-weight:600}
.drop td:first-child{font-size:13px;font-weight:400}
.caption{margin-top:12px}
.mini{display:inline-block;width:60px;height:7px;background:#e8efec;margin-right:8px;text-align:left;vertical-align:middle}
.mini i{display:block;background:var(--pine);height:100%}
.hist{display:grid;grid-template-columns:repeat(6,1fr);gap:5px;margin:16px 0 4px;align-items:end;text-align:center}
.bin{font-size:12px;color:var(--muted);white-space:nowrap}
.bin b{display:block;color:var(--ink);font-weight:500}
.bin i{display:block;width:76%;background:#579885;margin:3px auto 4px;border-radius:2px 2px 0 0}
.tools{justify-content:flex-start;gap:9px;margin:14px 0}
.tools input{margin-left:auto}
.actions{display:flex;gap:6px}
.actions button,td button{padding:4px 10px;font-size:13px}
.actions b{align-self:center;font-size:13px;padding:0 6px}
#orders{padding:22px 25px}
#orders table{min-width:800px}
#orders td,#orders th{padding-block:7px}
#orders p{margin-top:6px}
#orders td button{color:var(--pine)}
#orders td:nth-child(2),#orders th:nth-child(2){text-align:left}
#orders tr[data-errors]{background:#fff5ed}
details{padding:14px 22px;background:white;border:1px solid var(--edge);border-radius:10px;margin:16px 0}
summary{cursor:pointer;font-weight:600}
details p{margin:10px 0 0;overflow-wrap:anywhere}
footer{margin-top:16px;overflow-wrap:anywhere}
@media(max-width:950px){
.overview,.measure{display:block}
article+article{border:0;border-top:1px solid var(--edge)}
.tools input{margin-left:0}
}
@media(max-width:620px){
main,.nav{padding-inline:13px}
article,#orders{padding:16px}
h1{font-size:20px}
h2{font-size:16px}
.nav{gap:10px}
nav{width:100%}
nav button{flex:1;padding-inline:6px}
.big{font-size:37px}
.tools{display:grid;grid-template-columns:1fr 1fr}
input,select{width:100%;min-width:0;font-size:14px}
.lead{padding-block:16px}
.bar{grid-template-columns:32px 1fr 60px}
.line{gap:6px}
.mini{display:none}
.bin{font-size:11px}
th,td{padding-inline:5px}
}
`
function reader(data) {
  const $ = id => document.getElementById(id)
  const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const n = x => x.toLocaleString('zh-CN')
  const pct = x => Number.isFinite(x) ? (100 * x).toFixed(2) + '%' : '—'
  const signed = x => (x > 0 ? '+' : '') + n(x)
  const ms = x => x == null ? '—' : x.toFixed(3)
  const names = { first:'首轮记录', full:'原样本复测', confirm:'独立确认' }
  const groups = { Edge:'边界压力', Tiny:'微型对照', Dev:'常规开发', BlindTiny:'微型留出', Blind:'常规留出' }
  const format = key => groups[key] || key
  const pair = r => r.reference && r.candidate
  const saved = r => pair(r) ? r.reference.sheets - r.candidate.sheets : 0
  const extra = r => pair(r) ? r.candidate.cuts - r.reference.cuts : 0
  const runtime = r => r.candidate?.ms ?? 0
  const tests = {
    '全部结果': () => true,
    '省板': r => saved(r) > 0,
    '等板': r => pair(r) && !saved(r),
    '增板': r => saved(r) < 0,
    '多刀': r => extra(r) > 0,
    '省板但多刀': r => saved(r) > 0 && extra(r) > 0,
    '少刀': r => extra(r) < 0,
    '最优值未命中': r => r.optimum != null && r.candidate?.sheets !== r.optimum,
    '退步或异常': r => r.errors.length || saved(r) < 0 || (!saved(r) && extra(r) > 0)
  }
  const sort = {
    '按编号': null, '省板最多': (a,b) => saved(b) - saved(a),
    '增刀最多': (a,b) => extra(b) - extra(a),
    '求解最慢': (a,b) => runtime(b) - runtime(a)
  }
  const runs = Object.keys(data.runs)
  let name = runs.at(-1), page = 0
  const perPage = 15
  function table(headings, body, cls='') {
    return '<div class="tablebox"><table class="' + cls + '"><thead><tr>' +
      headings.map(s => '<th scope="col">' + s + '</th>').join('') + '</tr></thead><tbody>' + body + '</tbody></table></div>'
  }
  const tr = cells => '<tr>' + cells.map(s => '<td>' + s + '</td>').join('') + '</tr>'
  const option = (key, label = key) => '<option value="' + esc(key) + '">' + esc(label) + '</option>'
  function render() {
    const run = data.runs[name]
    const t = run.total, a = t.candidate, b = t.reference
    $('runs').innerHTML = runs.map(key => '<button data-tab="'+ key + '" aria-pressed="' + (key === name) + '">' + names[key] + '</button>').join('')
    const first = data.runs.first.total.candidate
    const notes = {
      first:'开发期间，命令行参数被误解析，提前执行了完整样本。此处保存首次运行记录，仅用于比较后续变化。',
      full:'复用首轮的全部订单，观察迭代前后变化。相对首轮优化器，合计用板变化 ' + signed(a.sheets - first.sheets) + ' 张，刀数变化 ' + signed(a.cuts - first.cuts) + ' 刀。',
      confirm:'算法冻结后换种子复验。580 份新生成的订单，另有 20 份人工边界订单与原样本重复。两轮单独统计。'
    }
    $('intro').innerHTML = '<h1>' + names[name] + '<span class="tag ' + (run.errors.length ? 'bad' : '') + '">' +
      (run.errors.length ? '未通过验收' : '通过预设验收') + '</span></h1><p>' + notes[name] + '</p>' +
      run.errors.map(e => '<p class="bad">' + esc(e) + '</p>').join('')
    $('scope').textContent = n(t.orders) + ' 单　' + n(t.parts) + ' 件'
    const bar = (label, value, color) => '<div class="bar"><span>' + label + '</span><div class="track '+color+'"><i style="width:' +
      pct(value / Math.max(a.sheets,b.sheets)) + '"></i></div><b>' + n(value) + ' 张</b></div>'
    const current = run.groups.find(g => g.name === 'Blind')
    // Additional results are archived for v1 only. Hide them for future benchmark revisions.
    $('extended').hidden=name!=='confirm'||run.fingerprint!=='6a88b5c14f2ab384c21996e2a4502b253d3f22e0a39fbf6a9c77b11a21b5c4b2'
    $('material').innerHTML = '<h2>用板量对比 · 面积降序首适配基线</h2><div class="number"><span class="big">' +
      pct(Math.abs(t.savedRatio)) + '<small>' + (t.saved < 0 ? '增板率' : '节板率') + '</small></span><b>' +
      (t.saved < 0 ? '多用 ' : '节省 ') + n(Math.abs(t.saved)) + ' 张</b></div>' +
      bar('基线',b.sheets,'wood') + bar('优化',a.sheets,'') +
      '<div class="strip">' + [t.better,t.pairs - t.better - t.worse,t.worse].map(count =>
        '<i style="width:' + pct(count / t.pairs) + '"></i>').join('') +
      '</div><div class="line"><span>省板 ' + t.better + ' 单</span><span>持平 ' + (t.pairs - t.better - t.worse) +
      ' 单</span><span>增板 ' + t.worse + ' 单</span></div>'
    $('trade').innerHTML = '<h2>材料与工序</h2>' +
      table(['指标','基线','优化'],[
        tr(['面积利用率',pct(b.utilisation),pct(a.utilisation)]),
        tr(['总刀数', n(b.cuts), n(a.cuts)]),
        tr(['微型最优命中', b.optimal + ' / ' + t.optimumCases,a.optimal + ' / ' + t.optimumCases])
      ].join(''),'drop') +
      '<p class="caption">优先减少板数。' + t.pairs + ' 单可比，其中 ' + t.extraCuts + ' 单刀数增加，' + t.failures + ' 单未通过逐单检查。</p>'
    const stats = $('view').value === 'group' ? run.groups : run.families
    const maximum = Math.max(.01,...stats.map(s => Math.abs(s.savedRatio)))
    const grouped = stats.map(s => tr([esc(format(s.name)), s.orders,
      n(s.reference.sheets) + ' → ' + n(s.candidate.sheets),
      '<span class="mini"><i style="width:' + pct(Math.abs(s.savedRatio) / maximum) + ';background:var(--' +
        (s.saved < 0 ? 'warn' : 'pine') + ')"></i></span>' + pct(s.savedRatio),
      n(s.reference.cuts) + ' → ' + n(s.candidate.cuts)
    ])).join('')
    $('groups').innerHTML = table(['类别','订单','用板 / 张','节板率','刀数'],grouped) +
      '<p class="caption">常规留出组 ' + current.orders + ' 单，基线与优化器相差 ' +
      Math.abs(current.saved) + ' 张，节板率 ' + pct(current.savedRatio) + '。类型视图仅统计常规开发和常规留出组。</p>'
    const pairs = run.rows.filter(pair)
    const q99 = key => pairs.map(r => r[key].ms).sort((a,b) => a-b)[Math.ceil(.99 * pairs.length) - 1]
    const bounds = [1,2,4,8,16,Infinity]
    const bins = bounds.map((max,i) => pairs.filter(r => runtime(r) < max && runtime(r) >= (bounds[i-1] || 0)).length)
    $('time').innerHTML = table(['算法','P50','P95','P99','最大'],[
      tr(['基线',ms(b.p50),ms(b.p95),ms(q99('reference')),ms(b.max)]),
      tr(['优化',ms(a.p50),ms(a.p95),ms(q99('candidate')),ms(a.max)])
    ].join('')) + '<div class="hist" aria-label="优化器耗时分布，单位为单">' +
      bins.map((v,i) => '<div class="bin"><b>' + v + '</b><i style="height:' + 56 * v / Math.max(1,...bins) + 'px"></i>' +
        ['&lt;1','1–2','2–4','4–8','8–16','≥16'][i] + '</div>').join('') +
      '</div><p>优化器各耗时区间的订单数，含下界、不含上界。</p>'
    $('env').textContent = 'Node ' + run.env.node + ' / ' + run.env.platform + ' / ' + run.env.arch + '　结果 SHA-256　' + run.fingerprint
    listing()
  }

  function listing() {
    const rows = data.runs[name].rows
    const query = $('search').value.trim().toLowerCase()
    const chosen = rows.filter(row =>
      (!$('group').value || row.group === $('group').value) && tests[$('result').value](row) &&
      [row.id, row.kind, format(row.group)].some(v => v.toLowerCase().includes(query)))
    const by = sort[$('sort').value]
    if (by) chosen.sort(by)
    const pages = Math.max(1,Math.ceil(chosen.length / perPage))
    page = Math.min(page,pages - 1)
    $('count').textContent = '共 ' + chosen.length + ' 单'
    $('page').textContent = (page + 1) + ' / ' + pages
    $('prev').disabled = page === 0
    $('next').disabled = page >= pages - 1
    const body = chosen.slice(page*perPage,(page+1)*perPage).map(row => {
      const valid = pair(row)
      const comparison = key => valid ? row.reference[key] + ' → ' + row.candidate[key] : '—'
      const content = tr([
        esc(row.id),esc(row.kind),row.parts,comparison('sheets'),
        valid ? '<span class="' + (saved(row) > 0 ? 'good' : saved(row) < 0 ? 'bad' : '') + '">' + signed(saved(row)) + '</span>' : '—',
        comparison('cuts'),valid ? '<span class="' + (extra(row) > 0 ? 'bad' : '') + '">' + signed(extra(row)) + '</span>' : '—',
        row.optimum ?? '—',ms(row.candidate?.ms),
        '<button data-job="' + esc(row.id) + '" aria-label="下载 ' + esc(row.id) + ' 的项目 JSON">下载项目</button>'
      ])
      return content + (row.errors.length ? '<tr data-errors><td colspan="10" class="bad">' + esc(row.errors.join('，')) + '</td></tr>' : '')
    }).join('')
    $('listing').innerHTML = chosen.length ?
      table(['编号','类型','件数','板数','省板','刀数','增刀','最少板数','优化 / ms','复验'],body) : '<p>没有匹配的订单，请调整筛选条件。</p>'
  }
  $('group').innerHTML = option('','全部分组') + Object.keys(groups).map(k => option(k,groups[k])).join('')
  $('sort').innerHTML = Object.keys(sort).map(k => option(k)).join('')
  $('result').innerHTML = Object.keys(tests).map(k => option(k)).join('')
  $('runs').onclick = event => {
    if (!event.target.dataset.tab) return
    name = event.target.dataset.tab
    page = 0
    render()
    $('runs').querySelector('[aria-pressed=true]').focus({ preventScroll:true })
  }
  $('view').onchange = render
  for (const id of ['group','result','sort','search']) $(id).oninput = () => { page = 0; listing() }
  $('prev').onclick = () => { page--; listing() }
  $('next').onclick = () => { page++; listing() }
  $('listing').onclick = event => {
    const id = event.target.dataset.job
    if (!id) return
    const job = data.jobs[data.runs[name].inputs][id]
    const url = URL.createObjectURL(new Blob([JSON.stringify(job,null,2)], { type:'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name + '-' + id + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url),30000)
  }
  render()
}
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>寸木 · 排版评测</title>
<style>${css}</style>
</head>
<body>
<header><div class="nav">
<div class="brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="#115d49"/><path d="M6 24Q7 8 26 6M11 26Q12 12 26 11M15 26Q16 17 26 15" fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round"/><rect x="20" y="20" width="6" height="6" rx="1.5" fill="#edc68e"/></svg>寸木<small>排版评测</small></div>
<nav id="runs" aria-label="评测轮次"></nav>
</div></header>
<main>
<div class="lead line"><div id="intro"></div><b id="scope"></b></div>
<section class="overview"><article class="board" id="material"></article><article id="trade"></article></section>
<section class="measure">
<article><div class="line"><h2>基线与优化器对照</h2><select id="view" aria-label="统计维度"><option value="group">按样本分组</option><option value="family">按常规类型</option></select></div><div id="groups"></div></article>
<article><h2>单次求解耗时 <span class="sub">/ ms</span></h2><div id="time"></div></article>
</section>
<details id="extended"><summary>追加挑战 · 对比 16 种切法及单板补搜</summary>
<p>独立确认中有 400 份常规订单，另用 4 种排序、2 种余料打分、2 种分割方向组合，每单择优作为较强基线。用板从 2,691 张减到 2,630 张，节省 2.27%。61 单省板，339 单持平。相同板数下，Dev-120、Blind-041、Blind-046 分别多切 1、1、2 刀。该对照与下表的简单基线分开统计。</p>
<p>另取 120 单从已知贯通切法生成的独立挑战，每单 9 至 18 件。默认策略找到 21 份单板方案，其余 99 单中，可选补搜找回 98 单。仍有 1 单虽有单板解但没有找到。此组及手工排法均未并入主评测。</p></details>
<details><summary>如何理解这次评测</summary>
<p>基线将零件按面积从大到小排序，依次放入首个可用矩形，优先横切。优化器保留基线，并尝试更多顺序、方向和切法。节板率等于相对基线减少的张数除以基线用板张数。对照仅代表本项目的简单算法，无法推断相对人工或商用排版软件的收益。</p>
<p>每单从修边后的整板开始，独立逐刀回放，核对数量、尺寸、方向、余料及面积守恒。两种算法各执行两遍，检查输出一致且输入未改写。合计利用率按成品总面积除以原板毛面积计算。边界组包含极大板材与 300 件订单。</p>
<p>硬性门槛要求逐单不多用板、同板数不多切，常规留出组合计用板严格减少。微型组与微型留出组共 180 单，要求至少 98% 达到穷举最少板数。只有这些小整数订单有最优值证明。等板多刀、增板、校验失败或运行错误均可通过“退步或异常”筛选。</p>
<p>首轮记录与原样本复测使用相同订单。新种子确认采用相同生成规则，沿用原验收门槛。各组都是合成订单，未在真实工坊验证。时间为首次求解调用，排除校验与读写，采用最近秩分位数。机器负载会影响尾部耗时。</p></details>
<section id="orders">
<div class="line"><h2>逐单复核 <span id="count" class="sub" aria-live="polite"></span></h2><div class="actions"><button id="prev">上一页</button><b id="page" aria-live="polite"></b><button id="next">下一页</button></div></div>
<p>板数与刀数按基线 → 优化排列。下载项目 JSON 后可在寸木中打开，使用当前算法重算。各轮编号可能相同，请保留文件名前缀。</p>
<div class="tools"><select id="group" aria-label="分组"></select><select id="result" aria-label="筛选结果"></select><select id="sort" aria-label="排序"></select><input type="search" id="search" placeholder="搜索编号或类型" aria-label="搜索编号或类型"></div>
<div id="listing"></div>
</section>
<footer id="env"></footer>
</main>
<script>(${reader.toString()})(${JSON.stringify(data).replaceAll('<','\\u003c')})</script>
</body></html>`
const path = new URL('../release/Benchmark.html', import.meta.url)
mkdirSync(new URL('.', path), { recursive:true })
writeFileSync(path, html)
console.log('release/Benchmark.html', Object.keys(data.runs).join(' / '), Buffer.byteLength(html), 'bytes')

