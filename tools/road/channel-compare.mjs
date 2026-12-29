// Compare the same four consecutive frames at two distances, and a city approach.
// Nearest-neighbour enlargement makes missed samples visible without added detail.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const folder = '.local/road/channel'
const layers = []
for (const [k, tag] of ['before', 'after'].entries()) {
  const left = k * 972
  const label = (y, title, sub) => {
    const input = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="964" height="54">
   <rect width="964" height="54" fill="#151927"/>
   <g font-family="Arial,sans-serif"><text x="18" y="35" fill="${k ? '#63ead9' : '#ff9aa7'}" font-size="24" font-weight="bold">${title}</text>
   <text x="945" y="34" text-anchor="end" font-size="21" fill="#ebecff">${sub}</text></g></svg>`)
    layers.push({ input, top: y, left })
  }
  const load = (id) => sharp(folder + '/' + tag + '-1280/' + id + '.png')
  for (const [i, start] of [288, 166].entries()) {
    const top = i * 248
    label(
      top,
      k ? 'Sonra' : 'Önce',
      i ? '166,0 – 163,6 m    ·    4 ardışık kare' : '288,0 – 285,6 m    ·    4 ardışık kare',
    )
    for (let n = 0; n < 4; n++) {
      const f = load('clean-' + +(start - 0.8 * n).toFixed(1))
      const { width } = await f.metadata()
      const w = i ? 140 : 84,
        h = i ? 108 : 65
      const input = await f
        .extract({ left: Math.floor((width - w) / 2), top: i ? 190 : 229, width: w, height: h })
        .resize(238, 184, { fit: 'fill', kernel: 'nearest' })
        .png()
        .toBuffer()
      layers.push({ left: left + n * 242, top: top + 54, input })
    }
  }
  label(496, k ? 'Sonra' : 'Önce', 'South Channel    ·    38 m')
  const input = await load('road-38').resize(964).png().toBuffer()
  layers.push({ input, left, top: 550 })
}
await mkdir('docs', { recursive: true })
await sharp({ create: { width: 1936, height: 1093, channels: 3, background: '#080d16' } })
  .composite(layers)
  .jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
  .toFile('docs/road-channel.jpg')
