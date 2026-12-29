import {
  bind,
  T,
  pi,
  c,
  s,
  rand,
  range,
  pick,
  box,
  quad,
  tri,
  rod,
  wall,
  slab,
  outline,
  add,
  mul,
  mix,
} from './mesh.mjs'

export function bay(side) {
  const x = side * 126
  quad('bay', [x - 113, -3.5, 0], [x + 113, -3.5, 0], [x + 113, -3.5, -192], [x - 113, -3.5, -192], [0, 0, 4, 4])
}
export function jetty(side, from, to, z) {
  const x = side * (from + to) * 0.5,
    n = Math.ceil((to - from) / 3.7)
  box(1, x, -2.93, z, to - from, 0.49, 2.25)
  box(11, x, -2.66, z, to - from, 0.09, 2.2)
  for (const k of [-1, 1]) {
    box(22, x, -2.88, z + k * 1.137, to - from, 0.079, 0.038)
    for (let i = 0; i < n; i++) {
      const u = side * (from + ((i + 0.5) * (to - from)) / n),
        v = z + k * 1.2
      rod(1, [u, -3.62, v], [u, -2.1, v], 0.16, 7)
      rod(i % 2 === 0 ? 22 : 4, [u, -2.12, v], [u, -1.97, v], 0.17, 7)
    }
  }
}
// Longitudinal cross sections from tip of bow to diving platform. Local +x points to open water.
export function yacht(side, x, z, scale = 1, flybridge = true) {
  const point = (u, y, v) => [side * (x + u * scale), -3.5 + y * scale, z + v * scale]
  const beam = (mat, a, b, r, n = 5, r2 = r) => rod(mat, point(...a), point(...b), r * scale, n, r2 * scale)
  const part = (mat, x, y, z, w, h, d) => box(mat, ...point(x, y, z), w * scale, h * scale, d * scale)
  function face(mat, a, b, c, d) {
    if (side === 1) quad(mat, point(...a), point(...b), point(...c), point(...d))
    else quad(mat, point(...d), point(...c), point(...b), point(...a))
  }
  function shell(sections, lower, upper, m, top) {
    // Body panels meander around a sequence of transverse frames.
    for (let i = 1; i < sections.length; i++) {
      const [x0, w0, k0 = 0] = sections[i - 1],
        [x1, w1, k1 = 0] = sections[i]
      const map = (x, w, h, g, l) => [x + (h === upper ? g : 0), h, l * w * (h === upper ? 1 : 0.9)]
      for (const l of [-1, 1]) {
        const a = map(x0, w0, lower, k0, l),
          b = map(x1, w1, lower, k1, l)
        const c = map(x1, w1, upper, k1, l),
          d = map(x0, w0, upper, k0, l)
        if (l > 0) face(m, a, b, c, d)
        else face(m, d, c, b, a)
      }
      face(top, [x0 + k0, upper, w0], [x1 + k1, upper, w1], [x1 + k1, upper, -w1], [x0 + k0, upper, -w0])
    }
    for (const [x, w, k = 0] of [sections[0], sections.at(-1)]) {
      const l = x > 0 ? 1 : -1
      face(m, [x, lower, l * w * 0.9], [x, lower, -l * w * 0.9], [x + k, upper, -l * w], [x + k, upper, l * w])
    }
  }
  const chine = [
    [-11, 2.8, -0.58],
    [-8.9, 3.2],
    [-2, 3.46],
    [3.2, 3.1],
    [7.3, 2.45],
    [10.1, 1.47],
    [11.7, 0.15, 0.55],
  ]
  shell(chine, -0.25, 1.93, 4, 8)
  part(8, -11.52, 0.51, 0, 2.5, 0.3, 5.4)
  for (const l of [-1, 1]) {
    for (let k = 1; k < chine.length; k++) {
      const [a, b, ka = 0] = chine[k - 1],
        [u, v, ku = 0] = chine[k]
      for (const f of [0.08, 0.75, 1]) {
        const h = -0.25 + 2.18 * f
        beam(
          f === 0.08 ? 17 : f === 0.75 ? 3 : 8,
          [a + ka * f, h, l * b * (0.9 + 0.1 * f)],
          [u + ku * f, h, l * v * (0.9 + 0.1 * f)],
          f === 0.75 ? 0.116 : 0.074,
        )
      }
      const sta = [a + ka, 2.61, l * b],
        end = [u + ku, 2.61, l * v]
      beam(4, sta, end, 0.049)
      for (let f = 0; f < 1; f += 0.5) {
        const q = mix(sta, end, f)
        beam(4, [q[0], 1.9, q[2]], q, 0.041, 4)
      }
    }
    for (let k = 0; k < 5; k++) {
      const q = -7.45 + 2.33 * k,
        w = (k < 3 ? 3.33 : 3.17) * l
      part(25, q, 1.1, w, 1.28, 0.39, 0.081)
    }
    beam(8, [-10, 1.88, l * 2.63], [-8, 4.55, l * 2.7], 0.2, 5)
    beam(8, [-6, 1.88, l * 2.63], [-4, 4.55, l * 2.7], 0.2, 5)
  }
  shell(
    [
      [-7.35, 2.8],
      [-2, 2.84],
      [3.85, 2.72],
      [7.45, 2.12, -2.1],
    ],
    1.9,
    3,
    4,
    8,
  )
  shell(
    [
      [-7.35, 2.64],
      [-3, 2.7],
      [3.45, 2.55],
      [5.89, 2.22, -2.45],
    ],
    3.02,
    4.5,
    26,
    8,
  )
  for (const l of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const q = -6.39 + 2.05 * k
      beam(5, [q, 3.1, l * 2.63], [q - 0.57, 4.53, l * 2.7], 0.077)
    }
    beam(22, [-9, 4.43, l * 2.66], [3.9, 4.43, l * 2.66], 0.052)
  }
  shell(
    [
      [-10.28, 2.9],
      [-3, 3],
      [4.5, 2.56],
    ],
    4.48,
    4.78,
    4,
    8,
  )
  if (flybridge) {
    shell(
      [
        [-5, 2.23],
        [-2, 2.35],
        [2.6, 1.98, -1.3],
      ],
      4.8,
      6.14,
      25,
      8,
    )
    shell(
      [
        [-7.73, 2.57],
        [-2, 2.58],
        [1.8, 2.14],
      ],
      6.14,
      6.42,
      4,
      8,
    )
    part(22, -5.04, 5.45, 0, 0.06, 1.03, 3.75)
    for (let k = 0; k < 4; k++) part(1, -5.13, 5.46, -1.57 + 1.05 * k, 0.08, 1.5, 0.11)
  }

  if (flybridge) {
    // Upholstered sun pads, steps to the stern and a pair of steel handrails.
    for (const dir of [-1, 1]) {
      part(2, 5.4, 2.05, dir * 1.2, 3.9, 0.33, 1.57)
      part(4, 3.9, 2.29, dir * 1.2, 0.66, 0.28, 1.57)
      beam(4, [-12.2, 0.76, dir * 1.93], [-9.88, 2.54, dir * 1.93], 0.047)
    }
    for (let i = 0; i < 5; i++) part(11, -12 + i * 0.38, 0.78 + i * 0.265, 0, 0.45, 0.17, 3.42)
  } else {
    // Sport fishing outriggers, aft rod holders, angled radio aerials.
    for (const dir of [-1, 1]) {
      beam(4, [-4.12, 4.73, dir * 2.31], [-9.7, 9.25, dir * 3.4], 0.081, 5, 0.037)
      beam(8, [-9.7, 9.25, dir * 3.4], [-9.17, 3.47, dir * 2.66], 0.019, 3)
      beam(4, [-9.17, 2.08, dir * 2.66], [-9.17, 3.47, dir * 2.66], 0.094, 5)
      part(dir === 1 ? 20 : 23, -9.73, 9.26, dir * 3.4, 0.13, 0.22, 0.13)
    }
    for (let k = -2; k <= 2; k++) beam(1, [-8.21, 4.73, k * 0.63], [-8.64, 5.41, k * 0.63], 0.062)
  }
  const mast = flybridge ? 6.42 : 4.78
  beam(8, [-2, mast, 0], [-3, mast + 2.8, 0], 0.32, 7, 0.1)
  beam(8, [-2.65, mast + 1.8, -1.5], [-2.65, mast + 1.8, 1.5], 0.081)
  for (const v of [-1, 1]) beam(4, [-2, mast, v], [-2, mast + 0.84, v], 0.36, 8, 0.45)
  part(20, -3, mast + 2.9, 0, 0.2, 0.2, 0.2)
  part(22, -7.5, 3.71, 0, 0.22, 1.28, 4.4)
  for (let k = 0; k < 6; k++) part(1, -7.71, 3.71, -2.1 + 0.84 * k, 0.19, 1.41, 0.13)
}

export function wheel(side, x, z, r = 24) {
  const angle = -side * 0.38,
    depth = 3.3
  const p = (u, v, t) => [x * side + c(angle) * u + s(angle) * t, r + 0.7 + v, z - s(angle) * u + c(angle) * t]
  const rim = (phase, radius, t) => p(c(phase) * radius, s(phase) * radius, t)
  const deck = outline(side * x, z, 27.5, 17.5, 2.4, 5, angle)
  slab(0, deck, -3.7, 1.3)
  for (const k of [-1, 1]) {
    for (const h of [-1, 1]) {
      rod(8, p(0, 0, k * 2.5), p(h * 10.3, -r - 3, k * 6.8), 0.54, 8, 0.82)
      rod(17, p(0, 0, k * 3.3), p(h * 10.3, -r - 3, k * 7.6), 0.082, 5)
    }
    rod(1, p(-8, -r * 0.75, k * 5.5), p(8, -r * 0.75, k * 5.5), 0.31, 5)
  }
  rod(1, p(0, 0, -depth), p(0, 0, depth), 2.34, 16)
  rod(16, p(0, 0, depth), p(0, 0, depth + 0.15), 2.12, 16)
  for (let j = 0; j < 18; j++) {
    const a = (T * j) / 18
    tri(21, p(0, 0, depth + 0.21), rim(a, 1.83, depth + 0.21), rim(a + 0.22, 1.83, depth + 0.21))
  }
}
export function wheelRotor() {
  const angle = 0,
    depth = 3.3,
    r = 24
  const rim = (a, d, z) => [d * c(a), d * s(a), z]
  const n = 36
  for (let i = 0; i < n; i++) {
    bind(2)
    const a = (T * i) / n,
      b = (T * (i + 1)) / n
    const glow = i % 12 < 4 ? 16 : i % 12 < 8 ? 17 : 19
    for (const k of [-1, 1]) {
      const t = (k * depth) / 2
      rod(glow, rim(a, r, t), rim(b, r, t), 0.16, 5)
      rod(8, rim(a, r - 1.36, t), rim(b, r - 1.36, t), 0.13, 5)
      rod(5, rim(a, r, t), rim(b, r - 1.36, t), 0.078, 4)
      rod(4, rim(a, r, t), rim(a, r - 1.36, t), 0.085, 4)
      rod(5, rim(a, 2.1, t * 0.65), rim(a, r - 1.36, t), 0.072, 4)
      rod(5, rim(b, 2.1, -t * 0.65), rim(a, r - 1.36, t), 0.043, 3)
    }
    rod(4, rim(a, r, -depth * 0.5), rim(a, r, depth * 0.5), 0.1, 5)
    const [u, v, t] = rim(a, r, 0)
    bind(3 + i)
    const cabin = outline(u, t, 2.62, 2.81, 0.45, 3, angle)
    slab(5, cabin, v - 1.51, 1.95)
    slab(8, cabin, v + 0.35, 0.115)
    for (const sign of [-1, 1]) {
      rod(4, [u, v, t + 1.4 * sign], [u, v, t + 1.64 * sign], 0.151, 8)
      for (const edge of [-1, 1])
        rod(8, [u + edge * 0.51, v - 1.38, t + 1.415 * sign], [u + edge * 0.51, v + 0.3, t + 1.415 * sign], 0.042, 4)
    }
    wall(glow, cabin, v - 1.49, 0.21)
    wall(22, cabin, v + 0.19, 0.14)
    for (let j = 0; j < 4; j++) {
      const [x, z] = cabin[j * 4]
      box(1, x, v - 0.58, z, 0.09, 1.93, 0.09, false)
    }
  }
}

// A 17-metre sloop in the harbour, sails furled. A different hull form, deck
// plan, rudder, coach roof, spreaders and rigging from the powered boats.
export function sloop(side, x, z, scale = 1) {
  const p = (u, v, h) => [side * (x + u * scale), -3.5 + h * scale, z + v * scale]
  const beam = (m, a, b, r = 0.049, n = 4) => rod(m, p(...a), p(...b), r * scale, n)
  const frames = [
    [-8.4, 1.24, 1.43],
    [-6.8, 1.94, 1.34],
    [-4, 2.12, 1.29],
    [0.8, 2.03, 1.36],
    [4.5, 1.43, 1.5],
    [7.8, 0.52, 1.83],
    [9, 0.055, 1.94],
  ]
  for (let i = 1; i < frames.length; i++) {
    const [x0, y0, h0] = frames[i - 1],
      [x1, y1, h1] = frames[i]
    const edge = (d, x, v, h, t) => p(x, d * v * (0.54 + 0.46 * t), -0.17 + (h + 0.17) * t)
    for (const d of [-1, 1]) {
      const a = (t) => edge(d, x0, y0, h0, t),
        b = (t) => edge(d, x1, y1, h1, t)
      for (const [i, l, r] of [
        [1, 0, 0.41],
        [2, 0.41, 0.51],
        [3, 0.51, 0.92],
        [4, 0.92, 1],
      ]) {
        const q = [a(l), b(l), b(r), a(r)]
        quad([0, 8, 17, 4, 11][i], ...(d === side ? q : q.reverse()))
      }
      for (const t of [1.4, 1.63]) rod(4, a(t), b(t), 0.027, 4)
      rod(4, a(1), a(1.63), 0.04, 5)
    }
    const roof = [p(x0, y0, h0), p(x1, y1, h1), p(x1, -y1, h1), p(x0, -y0, h0)]
    quad(11, ...(side === 1 ? roof : roof.reverse()))
  }
  const transom = [p(-8.4, -0.82, -0.2), p(-8.4, 0.82, -0.2), p(-8.4, 1.24, 1.43), p(-8.4, -1.24, 1.43)]
  quad(4, ...(side === 1 ? transom : transom.reverse()))
  const cabin = outline(side * (x - scale * 1.3), z, 6.82 * scale, 2.88 * scale, 0.86 * scale, 5)
  slab(4, cabin, -3.5 + 1.33 * scale, 0.73 * scale)
  wall(15, cabin, -3.5 + 2.07 * scale, 0.35 * scale)
  slab(4, cabin, -3.5 + 2.42 * scale, 0.21 * scale)
  for (const d of [-1, 1]) {
    for (let i = 0; i < 4; i++) beam(1, [-4 + i * 1.46, d * 1.46, 2], [-4 + i * 1.46, d * 1.46, 2.49], 0.075)
    beam(5, [0.32, 0, 16.57], [0.26, d * 1.96, 1.33], 0.021)
    beam(5, [0.32, 0, 16.57], [d > 0 ? 8.93 : -8.39, 0, 1.63], 0.03)
    for (let j = 0; j < 2; j++) beam(4, [0.32, 0, 8 + j * 4], [0.32, d * (2.48 - j * 0.86), 8 + j * 4.11], 0.051)
    beam(d > 0 ? 20 : 23, [0.32, d * 2.43, 8], [0.32, d * 2.43, 8.2], 0.082)
  }
  beam(4, [0.32, 0, 1.37], [0.32, 0, 16.74], 0.128, 8)
  beam(22, [0.32, 0, 16.74], [0.32, 0, 17.05], 0.1)
  beam(4, [0.32, 0, 4.41], [-6.72, 0, 4.19], 0.092, 6)
  beam(5, [0.32, 0, 4.87], [-6.64, 0, 4.46], 0.25, 8)
  beam(5, [-6.72, 0, 4.23], [0.32, 0, 12.1], 0.023)
  for (let k = 0; k < 7; k++) beam(8, [-0.5 - k, 0, 4.38 - k * 0.03], [-0.5 - k, 0, 5.16 - k * 0.05], 0.035)
  for (const d of [-1, 1]) beam(8, [-7.77, d * 0.88, 1.42], [-7.32, d * 0.85, 2.91], 0.061)
  beam(4, [-7.32, -0.85, 2.91], [-7.32, 0.85, 2.91], 0.078)
}
