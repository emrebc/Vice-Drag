import { T, pi, c, s, pick, rand, range, rod, box, quad, tri, slab, outline, add, mul, mix } from './mesh.mjs'

// Curved pinnate leaves use two folded surfaces, the leaflets and rachis share the same mask.
function crown(center, size, compact = false) {
  const n = compact ? 13 : 20
  const phase = rand() * T
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996323 + phase + range(-0.26, 0.26)
    const f = i / n,
      theta = -0.79 + f * 2.07 + range(-0.19, 0.19)
    const d = size * range(0.86, 1.13) * (1 - 0.31 * f * f)
    const forward = [c(a), 0, s(a)],
      right = [-s(a), 0, c(a)]
    const drift = range(-0.17, 0.17) * d
    // More upright new growth. Weight pulls the oldest fronds downward.
    const downward = (0.57 - 0.19 * f) * d
    const row = rand() < 0.6 ? 0 : 0.5,
      wd = (1 - f * 0.14) * range(0.165, 0.215) * d
    const twist = range(-0.7, 0.7),
      Y = [0, 1, 0]
    const normal = add(mul(Y, c(theta)), mul(forward, -s(theta)))
    const segments = compact ? 5 : 8
    let prev = [],
      u0 = 0
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        tt = t * t
      const along = d * t * (c(theta) - 0.13 * t * s(theta))
      const height = d * t * s(theta) - downward * tt
      let a = add(center, add(mul(forward, along), add(mul(Y, height), mul(right, drift * tt))))
      const twistNow = twist * t
      const b = add(mul(right, c(twistNow) * wd), mul(normal, s(twistNow) * wd))
      const folding = (0.36 + 0.15 * s(T * 0.5 * t)) * wd
      const down = add(a, mul(normal, -folding))
      let now = [add(down, mul(b, -1)), a, add(down, b)]
      if (j > 0) {
        // UV length follows the leaf's centerline. Edge folds catch different sky light.
        for (let k = 0; k < 2; k++)
          quad('fronds', prev[k], now[k], now[k + 1], prev[k + 1], [
            u0,
            row + (1 - k) * 0.249,
            t,
            row + (2 - k) * 0.249,
          ])
      }
      prev = now
      u0 = t
    }
  }
}
function trunk(x, y, z, h, r, base, tip, compact) {
  const levels = compact ? 6 : 10,
    n = compact ? 6 : 9
  let prev
  for (let l = 0; l <= levels; l++) {
    const t = l / levels
    const p = mix(base, tip, 1 - (1 - t) ** 1.57)
    p[1] = y + t * h
    const radius = r * (0.82 + 0.2 * (1 - t) + 0.52 * (1 - t) ** 13 + 0.16 * t ** 8)
    const next = []
    for (let k = 0; k <= n; k++) {
      const angle = (T * k) / n
      const q = add(p, [radius * c(angle), 0, -radius * s(angle)])
      next.push(q)
      if (k && l) {
        const v = (h * 0.66) / levels
        quad('bark', prev[k - 1], prev[k], next[k], next[k - 1], [(k - 1) / n, -l * v, k / n, -(l - 1) * v])
      }
    }
    prev = next
  }
}
export function palm(x, z, h, y = -2.4, compact = false, wrap = null) {
  const r = range(0.15, 0.23) * (compact ? 0.8 : 1)
  const base = [x, y, z],
    lean = range(-1.38, 1.38)
  const tip = [x + lean, y + h, z + range(-1.3, 1.3)]
  // Trunk, old leaf boots and fibrous crownshaft.
  trunk(x, y, z, h, r, base, tip, compact)
  rod(24, add(tip, [0, -1, 0]), tip, r * 1.2, 8, r * 1.62)
  const size = Math.min(4.78, 0.2 * h + 1.7) * range(0.89, 1.12)
  if (!compact) {
    for (let i = 0; i < 10; i++) {
      const a = i * 2.3999
      rod(
        i % 2 ? 1 : 24,
        add(tip, [0, -0.69 + i * 0.043, 0]),
        add(tip, [0.47 * c(a), -0.34 + rand() * 0.33, 0.47 * s(a)]),
        0.115,
        4,
        0.046,
      )
    }
    if (wrap != null) {
      for (let j = 0; j < 14; j++) {
        const f = (0.57 + j * 0.275) / h
        const p = mix(base, tip, 1 - (1 - f) ** 1.57)
        p[1] = y + f * h
        rod(wrap, p, add(p, [0, 0.042, 0]), r * 1.19, 8)
      }
    }
  }
  crown(tip, size, compact)
}
export function planting(x, z, length) {
  const p = outline(x, z, 1.8, length, 0.28, 3)
  slab(8, p, -2.4, 0.45)
  slab(24, outline(x, z, 1.58, length - 0.19, 0.24, 2), -2.0, 0.28)
  for (let i = 0; i < Math.floor(length * 1.35); i++) {
    const base = [x + range(-0.31, 0.31), -1.72, z + range(-0.44, 0.44) * length]
    const height = range(0.5, 1.24)
    for (let j = 0; j < 13; j++) {
      const a = (T * j) / 13 + range(-0.3, 0.3)
      const p = add(base, [c(a) * 0.65, height * rand(), s(a) * 0.65])
      const q = add(mix(base, p, 0.53), [0, 0.39, 0]),
        v = [-s(a) * 0.16, 0, c(a) * 0.16]
      const m = pick([24, 7, 27, 26, 28])
      quad(m, base, add(q, v), p, add(q, mul(v, -1)))
      quad(m, base, add(q, mul(v, -1)), p, add(q, v))
    }
  }
}
