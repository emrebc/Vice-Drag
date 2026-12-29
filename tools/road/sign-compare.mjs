// Compare each GLB's text with a render of the same lettering and no housing.
// All coordinates below refer to the fixed 1920x1080 chase camera in sign-check.
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const root = '.local/road/signs/'
const dists = process.env.PLACES?.split(',').map(Number) ?? [315, 248, 220, 194, 165, 142, 118, 98, 71, 49, 28]
const ids = (process.env.SIGNS || '0,2,3,5').split(',').map(Number)
const guide = [
  [-3.8, 7.49, 10.61, 3.24],
  [5.7, 7.49, 7.08, 3.24],
  [7.556, 9.63, 3.36, 0.97],
]
const panels = {
  0: guide,
  3: guide,
  2: [[0, 7.555, 14.862, 1.278]],
  5: [
    [0, 8.801, 11.313, 2.306],
    [-9.16, 8.501, 5.917, 1.899],
    [9.16, 8.501, 5.917, 1.899],
  ],
}
const tilt = Math.atan2(2.32, 23.07),
  focal = 540 / Math.tan(0.45)
const screenY = (y, d) => 540 - focal * Math.tan(tilt + Math.atan2(y - 2.47, d))
const file = (tag, id, d) => root + tag + '-' + id + '-' + d + '.png'
const results = []
for (const id of ids)
  for (const d of dists) {
    const frames = await Promise.all(
      ['before', 'after', 'control'].map((tag) =>
        sharp(file(tag, id, d))
          .greyscale()
          .raw()
          .toBuffer({ resolveWithObject: true }),
      ),
    )
    const [old, now, reference] = frames.map((o) => o.data)
    const width = frames[2].info.width
    assert.equal(old.length, now.length)
    assert.equal(old.length, reference.length)
    let pixels = 0,
      before = 0,
      after = 0
    // Retain only pixel centres at least 1.5 px inside the printed area.
    for (const [x, y, w, h] of panels[id]) {
      const min = screenY(y + h / 2, d),
        max = screenY(y - h / 2, d)
      for (let row = Math.ceil(min + 1); row <= Math.floor(max - 2); row++) {
        const scale = (focal * Math.cos(tilt) + (540 - row - 0.5) * Math.sin(tilt)) / d
        const lo = width / 2 + (x - w / 2) * scale,
          hi = width / 2 + (x + w / 2) * scale
        for (let col = Math.ceil(lo + 1); col <= Math.floor(hi - 2); col++) {
          const p = row * width + col
          assert.ok(col >= 0 && col < width && p >= 0 && p < old.length)
          before += Math.abs(old[p] - reference[p]) > 18 ? 1 : 0
          after += Math.abs(now[p] - reference[p]) > 18 ? 1 : 0
          pixels++
        }
      }
    }
    assert(pixels > 0)
    results.push({
      id,
      d,
      pixels,
      before,
      after,
      beforePct: +((100 * before) / pixels).toFixed(2),
      afterPct: +((100 * after) / pixels).toFixed(2),
    })
  }
console.table(results)
await writeFile(root + 'comparison.json', JSON.stringify(results, null, 2))
await mkdir('docs/signs', { recursive: true })
const layout = async (name, rows) => {
  const width = 960,
    layers = []
  for (let row = 0; row < rows.length; row++) {
    const [id, d] = rows[row]
    for (let i = 0; i < 2; i++) {
      const tag = i ? 'after' : 'before',
        left = i * (width + 8),
        top = row * 328
      const place = { 0: 'Biscayne Bay', 2: 'Palm Causeway', 3: 'Port Azure', 5: 'Sunwave' }[id]
      const text = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="60"><rect width="960" height="60" fill="#141923"/><g font-family="Arial,sans-serif"><text x="20" y="39" font-size="24" font-weight="bold" fill="${i ? '#79e5d0' : '#f4a1bc'}">${i ? 'Sonra' : 'Önce'}</text><text x="940" y="39" text-anchor="end" font-size="23" fill="#e6ebff">${place} · ${d} m</text></g></svg>`,
      )
      layers.push({ left, top, input: text })
      const f = sharp(file(tag, id, d))
      const m = await f.metadata()
      const h = Math.round((m.width * 260) / width)
      const cy = screenY(7.85, d)
      const input = await f
        .extract({ width: m.width, height: h, top: Math.max(0, Math.round(cy - h / 2)), left: 0 })
        .resize(width, 260, { fit: 'fill', kernel: 'nearest' })
        .png()
        .toBuffer()
      layers.push({ left, top: top + 60, input })
    }
  }
  await sharp({ create: { width: width * 2 + 8, height: 328 * rows.length - 8, channels: 3, background: '#090e1a' } })
    .composite(layers)
    .png()
    .toFile('docs/signs/' + name + '.png')
}
if (!process.env.PLACES && !process.env.SIGNS) {
  await layout('biscayne', [
    [0, 315],
    [0, 194],
    [0, 142],
    [0, 28],
  ])
  await layout('coast', [
    [3, 194],
    [3, 98],
    [2, 248],
    [5, 142],
  ])
}
for (const { id, d, after, pixels } of results) {
  assert(after / pixels < 0.01, `Model ${id} at ${d} m diverges from the unobstructed sign`)
}
