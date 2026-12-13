import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'

const read = (file) => readFile(file, 'utf8')
const bundle = async (entry, extra = {}) =>
  (
    await build({
      entryPoints: [entry],
      write: false,
      bundle: true,
      minify: true,
      legalComments: 'inline',
      charset: 'utf8',
      target: 'es2022',
      format: 'iife',
      ...extra,
    })
  ).outputFiles[0].text

const licenses = await Promise.all(
  ['react', 'react-dom', 'scheduler', 'lucide-react'].map(
    async (name) => name + '\n' + (await read('node_modules/' + name + '/LICENSE')).replace(/\r\n/g, '\n'),
  ),
)
const credit = licenses.join('\n\n')
async function render() {
  const worker = await bundle('src/worker.ts')
  const js = await bundle('src/main.tsx', { define: { WORKER_SOURCE: JSON.stringify(worker) } })
  const css = await bundle('src/style.css')
  return (
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#135747">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; worker-src blob:; img-src data: blob:; base-uri 'none'; form-action 'none'\">" +
    '<title>寸木 Grainplan · 板材排版</title><link rel="icon" href="data:,"><style>' +
    css +
    '</style></head>' +
    '<body><div id="root"></div><noscript>请在浏览器中启用 JavaScript。</noscript><script>' +
    js.replace(/<\/script/gi, '<\\/script') +
    '</script><!--\n' +
    credit.replaceAll('--', '—') +
    '\n--></body></html>\n'
  )
}
if (process.argv.includes('--serve')) {
  createServer(async (req, res) => {
    if (req.url !== '/') return res.writeHead(404).end()
    try {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(await render())
    } catch (e) {
      res.writeHead(500).end(String(e))
    }
  }).listen(4180, '127.0.0.1', () => console.log('http://127.0.0.1:4180'))
} else {
  await mkdir('release', { recursive: true })
  const html = await render()
  await writeFile('release/Grainplan.html', html)
  await writeFile('release/THIRD-PARTY.txt', credit)
  console.log(Buffer.byteLength(html) + ' bytes  SHA256 ' + createHash('sha256').update(html).digest('hex'))
}
