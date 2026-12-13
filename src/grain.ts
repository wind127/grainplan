// A deterministic, seamless veneer. One texture per document, no external images.
let cache = ''
export function grain() {
  if (cache) return cache
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const w = (canvas.width = 1024),
    h = (canvas.height = 512)
  const image = ctx.createImageData(w, h)
  let seed = 491
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const rows = Array.from({ length: h * 3 }, () => noise())
  const tau = Math.PI * 2
  for (let x = 0; x < w; x++) {
    const a = (x / w) * tau,
      s = Math.sin(a),
      t = Math.cos(2 * a)
    for (let y = 0; y < h; y++) {
      const b = (y / h) * tau
      const v =
        y +
        9 * s * Math.cos(b * 3) +
        2 * t * Math.cos(8 * b + a) +
        Math.sin(4 * a + b * 3) * 2 +
        14 * Math.sin(b + s) * Math.sin(b + s) +
        Math.sin(b * 9 + a) * 1.5
      const f = v * 3 + 0.45 * noise()
      const i = Math.floor(f),
        j = (i + rows.length) % rows.length
      const streak = rows[j] * (1 - f + i) + rows[(j + 1) % rows.length] * (f - i)
      const ring = Math.sin((18 * tau * v) / h + Math.cos((v / h) * tau * 8 + a)) * 0.5 + 0.5
      const g = (streak - 0.48) * 0.34 + 0.14 * (noise() - 0.5) + 0.12 * (ring ** 5 - 0.25)
      const p = (y * w + x) * 4
      image.data[p] = image.data[p + 1] = image.data[p + 2] = g > 0 ? 65 : 255
      image.data[p + 3] = Math.abs(g) * 255
    }
  }
  ctx.putImageData(image, 0, 0)
  cache = canvas.toDataURL()
  return cache
}
