import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
// Compare successive frames *after* following each fixture in screen space.
// The nearest portal is centered on deck station 37.5 m. Each crossbeam is 13 m apart.
const root = '.local/road/channel/',
  width = Number(process.env.W) || 1280
const mean = (a) => a.reduce((a, b) => a + b, 0) / a.length
const pct = (a, p) => a.toSorted((a, b) => a - b)[Math.floor(p * (a.length - 1))]
const tags = process.argv.slice(2)
if (!tags.length) tags.push('before', 'after')
for (const tag of tags) {
  const path = root + tag + '-' + width + '/'
  const { info, all } = JSON.parse(await readFile(path + 'run.json', 'utf8'))
  const tilt = Math.atan2(2.32, 16 + info.eye),
    focal = info.h / 2 / Math.tan(info.fov / 2)
  const project = (x, h, d) => {
    const q = d * Math.cos(tilt) - (h - 2.47) * Math.sin(tilt)
    return [
      info.w / 2 + (focal * x) / q,
      info.h / 2 - (focal * (d * Math.sin(tilt) + (h - 2.47) * Math.cos(tilt))) / q,
    ]
  }
  const results = []
  for (const [name, min, max] of [
    ['far', 250, 288],
    ['mid', 128, 166],
    ['near', 45, 83],
  ]) {
    const sequence = all.filter((f) => !f.urban && f.d >= min && f.d <= max)
    const differences = { arch: [], spot: [], amber: [] },
      levels = { arch: [], spot: [], amber: [] }
    let prev
    for (const shot of sequence) {
      const {
        data,
        info: { width: w, height: h, channels: c },
      } = await sharp(path + shot.path)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      const sample = (x, y, z, kind) => {
        const [px, py] = project(x, y, z),
          u = px - Math.floor((info.w - w) / 2) - 0.5,
          v = py - 0.5
        assert(u > 1 && u < w - 2 && v > 1 && v < h - 2)
        const i = Math.floor(u),
          j = Math.floor(v)
        let val = 0
        for (let m = i; m <= i + 1; m++)
          for (let n = j; n <= j + 1; n++) {
            const p = (n * w + m) * c,
              r = data[p],
              g = data[p + 1],
              b = data[p + 2]
            const light =
              kind === 'arch'
                ? Math.max(0, g - r)
                : kind === 'amber'
                  ? Math.max(0, r - b)
                  : 0.21 * r + 0.72 * g + 0.07 * b
            val += light * (1 - Math.abs(u - m)) * (1 - Math.abs(v - n))
          }
        return val
      }
      const d = shot.d
      const row = { arch: [], spot: [], amber: [] }
      const top = (j) => 2.51 + 20.52 * (1 - (j / 12 - 1) ** 2)
      const ref = tag === 'before'
      for (const side of [-1, 1]) {
        for (let m = 2; m <= 14; m++) {
          const t = m / 16
          row.arch.push(
            sample(
              side * 12.54 * t,
              6.26 + (top(3) - 6.26 - 0.35) * Math.sqrt(1 - t * t) - (ref ? 0.12 : 0.14),
              d - (ref ? 0.21 : 0.57),
              'arch',
            ),
          )
        }
        for (let j = 1; j <= 5; j++) {
          row.amber.push(
            sample(
              side * (12.54 - (ref ? 0.317 : 0.43)),
              (top(j) + top(j + 1)) / 2 - (ref ? 0.044 : 0.01),
              d + 6.5 * (j - 2.5),
              'amber',
            ),
          )
        }
      }
      for (const j of [5, 7, 9])
        for (const i of [-2, -1, 0, 1, 2])
          row.spot.push(
            sample(i * 4.8, top(j) - (ref ? 0.48 : 0.36), d + 6.5 * (j - 3) - (ref ? 0.19 : 0.46), 'spot'),
          )
      for (const k of Object.keys(row)) {
        levels[k].push(...row[k])
        if (prev) differences[k].push(...row[k].map((v, i) => Math.abs(v - prev[k][i])))
      }
      prev = row
    }
    for (const k of Object.keys(differences)) {
      const deltas = differences[k]
      if (!deltas.length) continue
      const n = (v) => +v.toFixed(2)
      results.push({
        tag,
        name,
        k,
        avg: n(mean(deltas)),
        p95: n(pct(deltas, 0.95)),
        max: n(Math.max(...deltas)),
        level: n(mean(levels[k])),
        jumps: deltas.filter((x) => x > 40).length,
        count: deltas.length,
      })
    }
  }
  console.table(results)
  await writeFile(path + 'measure.json', JSON.stringify(results, null, 2))
  // Guard against both flicker and "fixing" it by making the lights disappear.
  if (tag === 'after') {
    for (const row of results.filter((r) => r.name !== 'near' && r.k !== 'amber')) {
      assert(row.level > 40, 'The arch or downlights lost their contrast')
      assert(row.p95 < 25, 'Light fluctuation too high on approach')
    }
  }
}
