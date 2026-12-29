// Composite matched WebGPU framebuffers, keeping the game's colour and light.
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
const dir = 'docs/speed/'
const now = process.env.TURN || 'latest'
mkdirSync(dir, { recursive: true })
async function grid(file, title, cols, rows, cw = 960) {
  const pad = 29,
    space = 10
  let y = 121
  const width = 2 * cw + space + pad * 2,
    parts = [],
    labels = []
  function label(text, x, y, size, fill = '#eef4ff') {
    labels.push(
      `<text font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${size}" font-weight="bold" fill="${fill}" x="${x}" y="${y}">${text}</text>`,
    )
  }
  label('VICE DRAG    /    GECE SÜRÜŞÜ', pad, 36, 17, '#7ef1ec')
  label(title, pad, 79, 34)
  for (let i = 0; i < 2; i++) label(cols[i], pad + i * (cw + space), y - 4, 17, i ? '#ff779e' : '#a6b7ce')
  for (const [name, a, b, roi] of rows) {
    y += 42
    label(name, pad, y - 10, 18)
    const [left, top, w, h] = roi,
      ch = Math.round((h * cw) / w)
    for (const [i, src] of [a, b].entries()) {
      const input = await sharp('.local/speed/' + src + '.png')
        .extract({ left, top, width: w, height: h })
        .resize(cw, ch)
        .png()
        .toBuffer()
      parts.push({ top: y, left: pad + i * (cw + space), input })
    }
    y += ch + 5
  }
  const height = y + pad
  parts.push({
    left: 0,
    top: 0,
    input: Buffer.from(
      `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${labels.join('')}</svg>`,
    ),
  })
  await sharp({ create: { width, height, channels: 3, background: '#0c1121' } })
    .composite(parts)
    .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
    .toFile(dir + file + '.jpg')
}
await grid(
  'paint',
  'Trafikte gövde ve tavan renkleri',
  ['ÖNCE', 'YENİ BOYALAR'],
  ['Honda Civic', 'Hyundai Tucson', 'Škoda Octavia RS', 'Opel Astra GTC'].map((s, i) => [
    s,
    'before/paint-' + i,
    now + '/paint-' + i,
    [0, 245, 1440, 338],
  ]),
)
await grid(
  'road',
  'Şerit çizgilerindeki reflektörler',
  ['ÖNCE', 'REFLEKTÖRLER KALDIRILDI'],
  [
    [
      'Kaput kamerası  ·  İki karede de hız bulanıklığı kapalı',
      'before/drive-1',
      now + '/off-1',
      [0, 170, 1440, 552],
    ],
    ['Yol yüzeyi  ·  Aynı konum ve açı', 'before/drive-1', now + '/off-1', [325, 387, 790, 239]],
  ],
  908,
)
await grid(
  'blur',
  'Hız bulanıklığı   /   280 km/sa',
  ['KAPALI', 'AÇIK'],
  [
    ['Dış kamera', now + '/off-0', now + '/drive-0', [0, 0, 1440, 810]],
    ['Asfalt ve şerit çizgisi  ·  Yakın plan', now + '/off-0', now + '/drive-0', [55, 480, 478, 244]],
    ['Kaput kamerası', now + '/off-1', now + '/drive-1', [0, 0, 1440, 810]],
  ],
)
