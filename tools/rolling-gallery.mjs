// Matched framebuffer crops from qa-streaks. All labels sit outside the images.
import sharp from 'sharp'
import { readFileSync, mkdirSync, copyFileSync } from 'node:fs'
const src = '.local/rolling/' + (process.env.TURN || 'ribbon2') + '/'
const dest = 'docs/rolling/'
mkdirSync(dest, { recursive: true })
const manifest = JSON.parse(readFileSync('public/cars/manifest.json', 'utf8'))
async function sheet(name, entries, cols, crop) {
  const margin = 22,
    gap = 12,
    bar = 42
  const width = crop.width * cols + gap * (cols - 1) + 2 * margin
  const height = (crop.height + bar + gap) * Math.ceil(entries.length / cols) - gap + 2 * margin
  const tiles = []
  for (const [i, [frame, label]] of entries.entries()) {
    const left = margin + (i % cols) * (crop.width + gap)
    const top = margin + Math.floor(i / cols) * (crop.height + bar + gap)
    const text =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      crop.width +
      '" height="42"><rect y="6" width="5" height="21" fill="#fd2566"/>' +
      '<text x="17" y="24" fill="#e9f2ff" font-family="Arial" font-weight="bold" font-size="20">' +
      label +
      '</text></svg>'
    tiles.push({ input: Buffer.from(text), top, left })
    const input = await sharp(src + frame + '.png')
      .extract(crop)
      .png()
      .toBuffer()
    tiles.push({ input, left, top: top + bar })
  }
  await sharp({ create: { width, height, channels: 3, background: '#060c18' } })
    .composite(tiles)
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toFile(dest + name + '.jpg')
}
await sheet(
  'trails',
  [
    ['r34-off', 'R34    /    Nitro açık, stop izi kapalı'],
    ['r34-on', 'R34    /    Nitro ve stop izi açık'],
    ['r34-gas', 'R34    /    Tam gaz, nitro kapalı'],
    ['r34-swerve', 'R34    /    Nitroyla şerit değişimi'],
  ],
  2,
  { left: 296, top: 318, width: 848, height: 484 },
)
await sheet(
  'lineup',
  manifest.players.map((p) => [p.id + '-on', p.name]),
  3,
  { left: 450, top: 363, width: 540, height: 413 },
)
copyFileSync(src + 'report.json', dest + 'trails.json')
