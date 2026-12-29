import { sunwave } from './sunwave.mjs'
import { channel } from './channel.mjs'
import { concrete } from './pavement.mjs'
import { Model } from './mesh.mjs'
import { directionSigns, fascia, signCase } from './signs.mjs'

// The pylons taper towards their capitals. The lower part follows the outside edge
// of the deck. Each stay ends at a cast anchor that extends under the shoulder.
async function bridge(g) {
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  g.define('Ivory stone', { ...(await concrete()), rough: 0.89, metal: 0.02, emission: 0x182745 })
  g.define('Blue flood', { base: 0x2ea6bd, emission: 0x2485d5, strength: 0.52 })
  g.define('Pink flood', { base: 0xd896ad, emission: 0xdf4f84, strength: 0.5 })
  g.define('White strands', { base: 0xf7f5ed, emission: 0x949fb5, strength: 0.55, rough: 0.36, metal: 0.28 })
  g.define('Sea glass', { emission: 0x19d6f4, strength: 2 })
  g.define('Hibiscus', { emission: 0xff3389, strength: 2.5 })
  g.define('Aircraft light', { emission: 0xff2214, strength: 8 })
  const white = 0xffffff,
    edge = 0x9ab8bf,
    dark = 0x384057
  for (const d of [54, 138]) {
    const z = -d
    const alt = d > 100
    const neon = alt ? 'Hibiscus' : 'Sea glass',
      flood = alt ? 'Pink flood' : 'Blue flood'
    // Box girder between legs, chamfered face; a lit symmetrical stepped crown below it.
    b('Ivory stone', white, 0, 25, z, 20.6, 2.04, 2.18)
    b('Paint', dark, 0, 25, z + 1.12, 19.54, 1.18, 0.084)
    b(flood, white, 0, 25, z + 1.18, 19.57, 0.82, 0.083)
    b(neon, white, 0, 24.13, z + 1.12, 19.5, 0.125, 0.14)
    b('Ivory stone', white, 0, 25.75, z + 1.25, 2.8, 2.21, 0.5)
    b('Paint', dark, 0, 25.71, z + 1.56, 1.8, 1.77, 0.125, 0, 0, Math.PI / 4)
    b(neon, white, 0, 25.71, z + 1.66, 1.19, 1.19, 0.129, 0, 0, Math.PI / 4)
    for (const side of [-1, 1]) {
      const x = (a) => a * side
      const x0 = x(12.583)
      b('Ivory stone', edge, x0, 0.4, z, 0.753, 4.1, 5.38)
      b('Steel', dark, x0, 2.44, z, 0.8, 0.274, 5.43)
      // Ribbed steel bearing and paired recessed marker panels above the rail.
      for (const dy of [1.46, 2.28, 2.67]) {
        b('Steel', dark, x(12.173), dy, z, 0.078, 0.067, 5.32)
      }
      for (const dz of [-2.33, 2.33]) {
        b('Steel', dark, x(12.141), 1.866, z + dz, 0.105, 0.72, 0.31)
        b(neon, white, x(12.083), 1.867, z + dz, 0.023, 0.518, 0.079)
      }
      // Tapered chamfered concrete section, separate lit reveals along the edges.
      const X = (y) => x(12.537 - (y - 2.46) * 0.132)
      const steps = [
        [2.46, 0.435, 2.46],
        [12, 0.791, 2.19],
        [24, 0.995, 1.8],
        [33, 0.716, 1.461],
      ]
      const section = (y, w, l) => {
        const a = X(y),
          bevel = 0.177
        return [
          [a - w + bevel, y, z + l],
          [a + w - bevel, y, z + l],
          [a + w, y, z + l - bevel],
          [a + w, y, z - l + bevel],
          [a + w - bevel, y, z - l],
          [a - w + bevel, y, z - l],
          [a - w, y, z - l + bevel],
          [a - w, y, z + l - bevel],
        ]
      }
      for (let i = 0; i < steps.length - 1; i++) {
        const [lo, , lf] = steps[i],
          [hi, , hf] = steps[i + 1]
        const a = section(...steps[i]),
          c = section(...steps[i + 1])
        for (let j = 0; j < 8; j++) {
          const k = (j + 1) % 8
          g.quad(j === 0 ? flood : 'Ivory stone', a[j], a[k], c[k], c[j], j % 2 ? edge : white)
        }
        for (const dx of [-0.39, 0.39]) {
          rod(neon, white, [X(lo) + dx, lo, z + lf], [X(hi) + dx, hi, z + hf], 0.057, 8)
        }
      }
      const top = X(33)
      for (let j = 0; j < 3; j++) {
        b('Ivory stone', white, top, 33 + j * 0.45, z, 1.94 - j * 0.34, 0.452, 3.2 - j * 0.43)
        b(neon, white, top, 33.14 + j * 0.45, z, 1.96 - j * 0.34, 0.083, 3.24 - j * 0.43)
      }
      rod('Steel', dark, [top, 34.1, z], [top, 35, z], 0.11, 10)
      rod('Aircraft light', white, [top, 34.91, z], [top, 35.24, z], 0.157, 12, 0.157, true)
      for (const direction of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const y = 16 + i * 2.64,
            footZ = z + direction * (5.3 + i * 5.657)
          const base = [x(12.454), 1.29, footZ],
            head = [X(y), y, z + direction * 1.12]
          const mix = (t) => base.map((q, j) => q + (head[j] - q) * t)
          b('Ivory stone', edge, x(12.566), -0.011, footZ, 0.796, 2.71, 1.09)
          b('Steel', dark, x(12.566), 1.32, footZ, 0.825, 0.243, 0.954)
          rod('White strands', white, base, head, 0.074, 11)
          rod('Steel', 0x395273, base, mix(0.085), 0.185, 12, 0.121, true)
          rod('Steel', 0x566278, mix(0.9), head, 0.124, 12, 0.186, true)
          rod(neon, white, mix(0.085), mix(0.096), 0.136, 12)
          rod('Steel', 0x435871, mix(0.098), mix(0.11), 0.09, 10)
        }
      }
    }
  }
}

// The crossing carries a local street. Pier lights and green arrows mark the
// through lanes, two rows of recessed fixtures extend the marker rhythm inside.
async function crossing(g) {
  await fascia(g)
  const z = -72
  const s = 0x66728e,
    stone = 0xc7bdc3,
    dark = 0x35445c,
    white = 0xffffff
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  g.define('Sandstone', { ...(await concrete()), rough: 0.92, emission: 0x212039 })
  g.define('Teal', { emission: 0x27ceef, strength: 2.23 })
  g.define('Rose', { emission: 0xff347f, strength: 3.25 })
  g.define('Glowstrip', { emission: 0xffaf62, strength: 2.66 })
  g.define('Lane open', { emission: 0x54ff9a, strength: 1.89 })
  b('Sandstone', stone, 0, 7.446, z, 25.99, 0.85, 15.622)
  b('Rubber', 0x475663, 0, 7.895, z, 25.978, 0.098, 15.01)
  for (let i = -5; i <= 5; i++) {
    const zz = z + i * 1.429
    b('Paint', dark, 0, 6.83, zz, 25.9, 0.472, 0.143)
    b('Steel', s, 0, 6.648, zz, 25.95, 0.104, 0.451)
    if (i % 2 === 0) {
      for (const x of [-8.6, -2.87, 2.87, 8.6]) {
        b('Steel', dark, x, 6.527, zz - 0.43, 2.841, 0.289, 0.532)
        b('Glowstrip', white, x, 6.411, zz - 0.43, 2.71, 0.098, 0.427)
      }
    }
  }
  for (const e of [-1, 1]) {
    const front = z + e * 7.664
    b('Sandstone', stone, 0, 8.18, front, 25.944, 0.68, 0.573)
    b('Steel', s, 0, 8.53, front, 25.99, 0.103, 0.617)
    for (let i = -16; i <= 16; i++) {
      const x = i * 0.777
      b('Steel', dark, x, 8.855, front, 0.068, 0.651, 0.065)
      b('Steel', s, x, 8.633, front, 0.114, 0.161, 0.124)
    }
    for (const y of [8.77, 9.145]) rod('Steel', s, [-12.975, y, front], [12.975, y, front], 0.054, 10)
    for (const side of [-1, 1]) {
      const x = side * 12.565,
        p = z + e * 5.31
      b('Sandstone', stone, x, 3.53, p, 0.791, 7.157, 2.217)
      b('Sandstone', s, x, 1.58, p, 0.842, 0.741, 2.352)
      b('Sandstone', s, x, 5.983, p, 0.861, 0.847, 3.864)
      b('Sandstone', stone, x, 6.447, p, 0.865, 0.456, 4.21)
      for (const offset of [-0.355, 0.355]) {
        b('Teal', white, x + offset, 3.706, p + 1.136, 0.09, 3.602, 0.082)
      }
      b('Steel', dark, x, 3.93, p + 1.122, 0.638, 3.311, 0.123)
      for (let i = 0; i < 9; i++) b('Rose', white, x, 2.562 + i * 0.35, p + 1.191, 0.502, 0.055, 0.043)
    }
  }
  const face = z + 8.077
  signCase(g, 'Fascia', dark, 0, 7.555, face + 0.218, 14.862, 1.278, face - 0.143, [5.554, 5.554, 0.316, 0.166], true)
  for (const x of [-7.6, -3.8, 0, 3.8, 7.6]) {
    b('Steel', s, x, 6.204, face - 0.133, 1.237, 1.052, 0.241)
    b('Rubber', 0x101426, x, 6.205, face + 0.014, 1.142, 0.95, 0.067)
    b('Steel', dark, x, 6.725, face + 0.071, 1.305, 0.081, 0.423)
    b('Lane open', white, x, 6.233, face + 0.087, 0.106, 0.571, 0.049)
    for (const side of [-1, 1])
      b('Lane open', white, x + side * 0.141, 6.081, face + 0.084, 0.112, 0.458, 0.049, 0, 0, -side * Math.PI * 0.25)
  }
}
export async function landmark(i) {
  const names = [
    'Biscayne approach',
    'North channel bridge',
    'Palm causeway',
    'Port approach',
    'South Channel',
    'Sunwave Express',
  ]
  const g = new Model(names[i])
  if (i === 0 || i === 3) await directionSigns(g, i === 3)
  else if (i === 1) await bridge(g)
  else if (i === 2) await crossing(g)
  else if (i === 4) await channel(g)
  else if (i === 5) await sunwave(g)
  return g
}
