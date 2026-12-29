// Compare rolling four-car blockages with the same physics and throttle trace.
import { readFileSync } from 'node:fs'
const { Race, tune } = await import(
  '../' + (process.env.BASELINE ? '.local/dynamics/initial' : 'src') + '/race.ts'
)
const f = JSON.parse(readFileSync('public/cars/manifest.json'))
const s = {
  samples: 0,
  nearby: 0,
  four8: 0,
  four12: 0,
  four18: 0,
  five: 0,
  worst: 0,
  peakTime: 0,
  min: Infinity,
}
for (let seed = 1; seed <= 24; seed++) {
  const g = new Race(tune(f.players[seed % 12]), f.traffic, seed)
  g.contact = () => false
  let t = 0
  for (let i = 0; i < 120 * 125; i++) {
    const speed = seed % 3 ? 85 : 48 + 17 * Math.sin(i / 800)
    g.tick({ turn: 0, boost: false, brake: +(g.speed > speed + 1), gas: +(g.speed < speed) })
    if (i % 12 || g.speed < 39) continue
    let a = g.rivals.filter((o) => o.z > 0 && o.z < 125).sort((a, b) => a.z - b.z)
    let gap = Infinity,
      five = Infinity
    for (let j = 3; j < a.length; j++) {
      gap = Math.min(gap, a[j].z - a[j - 3].z)
      if (j > 3) five = Math.min(five, a[j].z - a[j - 4].z)
    }
    s.samples++
    s.nearby += a.length
    s.four8 += +(gap < 8)
    s.four12 += +(gap < 12)
    s.four18 += +(gap < 18)
    s.five += +(five < 14)
    t = gap < 12 ? t + 0.1 : 0
    s.peakTime = Math.max(s.peakTime, t)
    if (gap < s.min) {
      s.min = gap
      s.worst = [seed, g.t, a.map((v) => [v.lane, +v.z.toFixed(1), +v.speed.toFixed(1)])]
    }
  }
}
s.nearby /= s.samples
console.log(JSON.stringify(s, null, 1))
