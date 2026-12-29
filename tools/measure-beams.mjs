import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const path = '.local/xenon/' + (process.env.TURN || 'old') + '/'
// BEFORE compares two captured builds. Without it, use the original
// calibration in qa-xenon for the comparison.
const reference = process.env.BEFORE ? '.local/xenon/' + process.env.BEFORE + '/' : path
const previous = process.env.BEFORE ? 'new' : 'old'
const source = async (dir, mode) =>
  sharp(dir + 'map-' + mode + '.png')
    .removeAlpha()
    .raw()
    .toBuffer()
const [off, now, oldOff, old] = await Promise.all([
  source(path, 'off'),
  source(path, 'new'),
  source(reference, 'off'),
  source(reference, previous),
])
const beam = (dir, mode) =>
  JSON.parse(readFileSync(dir + 'beams.json')).find((f) => f.pose === 'map' && f.mode === mode).beam[2]
// Fixed 90 degree vertical FOV and 14 m vertical height, in QA only.
// Threshold is in screenshot luma (8 bit), not lux. Bin across 25 cm tiles
// to suppress grain from the wet-asphalt normal map and temporal dithering.
const ppm = 810 / 28
function read(img, x, z) {
  const i = (Math.round(405 + (14.5 - z) * ppm) * 1440 + Math.round(720 + x * ppm)) * 3
  return 0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2]
}
function measure(img, off) {
  let area = 0,
    center = 0,
    adjacent = 0
  const widths = {}
  for (let row = 0; row < 80; row++) {
    const z = 3.5 + (row + 0.5) / 4
    let width = 0
    for (let col = 0; col < 72; col++) {
      const x = -9 + (col + 0.5) / 4
      let diff = 0
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const u = x + i / 20,
            v = z + j / 20
          diff += read(img, u, v) - read(off, u, v)
        }
      diff /= 25
      if (diff >= 8) {
        area += 0.0625
        width += 0.25
      }
      if (z >= 6 && z < 15) {
        if (Math.abs(x) < 1) center += diff / (36 * 8)
        if (Math.abs(x) >= 3 && Math.abs(x) < 4.5) adjacent += diff / (36 * 12)
      }
    }
    if ([6, 10, 14, 18].includes(Math.floor(z)))
      widths[Math.floor(z)] = (widths[Math.floor(z)] || 0) + width / 4
  }
  return { area, center, adjacent, widths }
}
const data = {
  old: measure(old, oldOff),
  new: measure(now, off),
  intensity: beam(path, 'new') / beam(reference, previous),
}
console.log(data)
writeFileSync(path + 'coverage.json', JSON.stringify(data, null, 2))
assert.ok(data.new.area > data.old.area)
assert.ok(data.new.center >= data.old.center * 0.99)
assert.ok(data.new.adjacent > data.old.adjacent)
assert.ok(data.new.widths[10] > data.old.widths[10])
assert.ok(data.intensity > 1)
assert.ok(Math.abs(beam(path, 'new') / 435 - 1.28) < 0.001)
