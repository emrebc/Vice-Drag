// Ocean View. Five stepped masonry bays on the quay. All distances in metres.
// The street elevation and oblique reference determine the ratios, not a survey.
import { T, s, c, rod, quad } from './mesh.mjs'
import { frame, block, turn, plate, uv, trim, tube, orb } from './shop-parts.mjs'
const panel = (i) => uv(512 + i * 128, 1408, 128, 128)
const room = (i) => uv(1024 + 256 * i, 1152, 256, 128)
const course = 3.21

function ripple(p, x, y, z, w, periods, rise, m, crest = 0) {
  const n = periods * 6
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    return [
      x + w * (t - 0.5),
      y + rise * s(t * periods * T) + crest * Math.max(0, 1 - 2 * Math.abs(t - 0.5)),
      z,
    ]
  })
  tube(p, m, points, 0.055, 5)
}

function suite(p, u, h, index, center = false) {
  const w = center ? 3.78 : 3.61
  // Recessed three-leaf casement with a transom and rounded metal balcony rails.
  const m = [1, 2, 1, 0, 0, 1, 2, 0, 1, 2, 1][index % 11]
  block(p, 33, u, h, 0.052, w + 0.37, 2.49, 0.21)
  plate(p, room(m), u, h, 0.18, w, 2.238)
  trim(p, 34, u, h, 0.233, w + 0.12, 2.36, 0.088, 0.174)
  for (const k of [-1, 1]) {
    block(p, 47, u + (k * w) / 6, h, 0.28, 0.072, 2.25, 0.15)
    block(p, 35, u + k * (w * 0.5 + 0.123), h, 0.297, 0.126, 2.55, 0.35)
  }
  block(p, 47, u, h + 0.39, 0.26, w, 0.079, 0.117)
  block(p, 35, u, h + 1.227, 0.564, w + 0.628, 0.171, 1.18)
  block(p, 33, u, h + 1.113, 0.601, w + 0.634, 0.095, 1.098)
  block(p, 32, u, h - 1.256, 0.53, w + 0.528, 0.248, 1.061)
  block(p, 34, u, h - 1.201, 1.069, w + 0.53, 0.057, 0.068)
  const rail = (a, b) => rod(33, p(...a), p(...b), 0.04, 5)
  for (const v of [-0.89, -0.59]) {
    rail([u - w * 0.51, h + v, 0.911], [u + w * 0.51, h + v, 0.911])
    for (const k of [-1, 1]) rail([u + k * w * 0.51, h + v, 0.911], [u + k * w * 0.51, h + v, 0.264])
  }
  for (let i = -3; i <= 3; i++) rail([u + i * w * 0.17, h - 1.15, 0.911], [u + i * w * 0.17, h - 0.59, 0.911])
}

function bay(p, i, width, roof, z) {
  const core = i === 0,
    outer = Math.abs(i) === 2,
    x = i * 6.27,
    h = 3.44
  const b = frame(x, 0, z, 0, p)
  block(b, 35, 0, (h + roof) / 2, -6.373, width, roof - h, 12.746)
  const rows = outer ? 3 : 4
  // Grazing light cones on the projecting piers share the baked atlas.
  for (let j = 0; j < rows; j++) {
    const v = 5.72 + j * course,
      k = (Math.abs(i) + j) % 4
    plate(b, panel(j === 0 ? 0 : k === 3 ? 2 : k === 1 ? 1 : 3), 0, v, 0.013, width, course + 0.002)
    suite(b, 0, v, j + 5 * (i + 2), core)
  }
  for (const dir of [-1, 1]) {
    const u = dir * (width * 0.5 - 0.449)
    const span = roof - 3.44
    block(b, 35, u, roof - 0.5 * span, 0.204, 0.824, span, 0.454)
    plate(b, uv(1792, 1664, 256, 128), u, roof - 0.5 * span, 0.436, 0.827, span)
    block(b, 47, u, roof + 0.059, 0.152, 0.876, 0.11, 0.635)
  }
  const brow = rows * course + 3.695
  block(b, 33, 0, brow, 0.394, 4.66, 0.198, 1.16)
  block(b, 32, 0, brow + 0.142, 0.382, 4.754, 0.084, 1.22)
  // Fill the spandrel above the top course and stagger the rooftop louvers.
  const upper = 5.72 + course * (rows - 0.5)
  if (roof > upper) plate(b, panel(2), 0, (upper + roof) / 2, 0.019, width, roof - upper)
  if (!outer) {
    for (const k of [-1, 1]) {
      block(b, 33, k * 1.164, roof + 0.473, -2.55, 1.775, 1.135, 2.955)
      for (let j = 0; j < 4; j++)
        block(b, 35, k * 1.164, roof + 0.13 + j * 0.226, -1.041, 1.727, 0.096, 0.147)
      block(b, 35, k * 1.164, roof + 1.115, -2.55, 1.948, 0.157, 3.075)
    }
  }
  block(b, 35, 0, roof - 0.057, -6.04, width + 0.078, 0.184, 13.107)
  if (!outer) {
    if (core)
      for (let j = -4; j <= 4; j++) {
        const top = roof + 0.184 * (4 - Math.abs(j))
        block(b, 35, j * 0.73, (top + roof - 0.24) / 2, -0.339, 0.738, top - roof + 0.24, 1.428)
      }
    ripple(b, 0, roof + 0.071, 0.546, width - 0.176, 7, 0.077, 21, core ? 0.78 : 0)
    block(b, 45, 0, roof - 0.2, 0.477, width - 0.24, 0.067, 0.063)
  } else {
    block(b, 47, 0, roof + 0.226, 0.22, 2.18, 0.525, 0.71)
    block(b, 17, 0, roof + 0.201, 0.605, 1.226, 0.093, 0.08)
    // The return wall is seen almost end-on by approaching traffic.
    const side = frame(Math.sign(i) * (width / 2), 0, -6.363, (Math.sign(i) * Math.PI) / 2, b)
    for (let k = -1; k <= 1; k++)
      for (let j = 0; j < 3; j++) {
        const u = 3.78 * k,
          v = 5.69 + course * j
        plate(side, panel((j + 1) % 4), u, v, 0.022, 3.78, course)
        plate(side, room((k + 2 * j + 1) % 3), u, v, 0.05, 2.803, 2.11)
        trim(side, 33, u, v, 0.088, 2.92, 2.21, 0.113, 0.129)
        block(side, 35, u, v + 1.17, 0.317, 3.29, 0.142, 0.738)
        block(side, 47, u, v, 0.127, 0.089, 2.12, 0.121)
        block(side, 47, u, v + 0.35, 0.13, 2.77, 0.067, 0.104)
      }
    block(side, 35, 0, 0.444, -0.06, 12.83, 5.838, 0.407)
    for (let j = -1; j <= 1; j++) {
      plate(side, room(j + 1), j * 3.86, 0.86, 0.184, 3.26, 3.39)
      trim(side, 34, j * 3.86, 0.86, 0.232, 3.4, 3.56, 0.124, 0.143)
    }
    block(side, 33, 0, 3.341, 0.397, 13.15, 0.45, 1.46)
    block(side, 21, 0, 3.416, 1.14, 13.08, 0.086, 0.092)
  }
}

function vase(p, x, z) {
  turn(
    p,
    x,
    -1.46,
    z,
    [
      [0.46, 0],
      [0.51, 0.077, 33],
      [0.38, 0.213, 34],
      [0.541, 0.926, 35],
      [0.579, 1.052, 34],
      [0.627, 1.147, 35],
      [0, 1.164, 32],
    ],
    14,
  )
  for (let j = 0; j < 9; j++) {
    const a = (T * j) / 9
    const leaf = frame(x, -0.35, z, a, p)
    const h = 0.78 + 0.37 * c(3 * a)
    const m = j % 2 ? 40 : 41
    const ends = [
      [0.03, 0, 0.021],
      [0.28, 0.68 * h, 0.125],
      [0.42, 0.88 * h, 0.128],
      [0.59, 0.958 * h, 0.082],
      [0.758, 0.86 * h, 0.017],
    ]
    for (let i = 1; i < ends.length; i++)
      for (const side of [-1, 1]) {
        const pt = ([z, y, w], d) => leaf(d * w, y - Math.abs(d) * w * 0.41, z)
        const a = ends[i - 1],
          b = ends[i]
        const verts = [pt(a, 0), pt(a, side), pt(b, side), pt(b, 0)]
        quad(m, ...verts)
        quad(m, ...verts.reverse())
      }
  }
}

function lobby(p) {
  block(p, 35, 0, 0.482, -6.158, 31.16, 5.854, 12.483)
  block(p, 33, 0, -1.911, 0.76, 31.85, 0.962, 3.872)
  block(p, 46, 0, -1.452, 1.341, 31.85, 0.086, 3.119)
  // The continuous stone landing includes contact shadows. The left and
  // right halves share the same cross-section with a mirrored UV ramp.
  for (const dir of [-1, 1]) {
    const at = (x, z) => p(x * dir, -1.407, z)
    const pts = [at(0, 2.898), at(15.925, 2.898), at(15.925, 0.01), at(0, 0.01)]
    let [a, b, c, d] = uv(1792, 1536, 128, 128)
    if (dir < 0) {
      pts.reverse()
      ;[b, d] = [d, b]
    }
    quad('strip', ...pts, [a, b, c, d])
  }
  for (let j = 0; j < 6; j++) {
    const h = 0.982 - 0.152 * j
    block(p, 33, 0, -2.4 + h * 0.5, 2.971 + j * 0.341, 6.64 + 0.123 * j, h, 0.348)
    block(p, 34, 0, -2.421 + h, 3.149 + j * 0.341, 6.66 + 0.124 * j, 0.055, 0.048)
  }
  // Tall, brass-edged lobby windows. The four main bays flank the central doors.
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = dir * (6.334 + i * 6.071)
      plate(p, uv(256 * (dir === -1 ? 1 - i : 2 + i), 1536, 256, 256), x, 0.79, 0.126, 4.879, 3.383)
      trim(p, 34, x, 0.79, 0.195, 4.936, 3.493, 0.126, 0.229)
      for (let j = -2; j <= 2; j++) block(p, 33, x + j * 0.939, 0.77, 0.303, 0.057, 3.31, 0.125)
      block(p, 34, x, 1.74, 0.307, 4.76, 0.099, 0.107)
      block(p, 35, x, -1.18, 0.373, 5.371, 0.559, 0.682)
      block(p, 34, x, -0.873, 0.397, 5.47, 0.077, 0.719)
      for (let j = -5; j <= 5; j++) {
        const a = x + j * 0.476
        rod(32, p(a, -0.881, 0.666), p(a, -0.278, 0.666), 0.033, 5)
      }
      rod(34, p(x - 2.44, -0.285, 0.671), p(x + 2.44, -0.285, 0.671), 0.054, 6)
    }
    for (let k = 0; k < 3; k++) {
      const x = dir * (3.177 + 6.09 * k)
      block(p, 35, x, 0.838, 0.487, 1.048, 4.55, 0.968)
      plate(p, uv(1920, 1536, 128, 128), x, 0.842, 0.985, 1.06, 4.55)
      for (let j = -2; j <= 2; j++) block(p, 45, x + j * 0.154, 0.933, 1.043, 0.049, 4.041, 0.069)
      for (let j = 0; j < 3; j++)
        block(p, j === 1 ? 34 : 35, x, 2.799 + j * 0.119, 0.625, 1.1 + 0.17 * j, 0.118, 1.257 + 0.117 * j)
      block(p, 34, x, -1.224, 0.61, 1.19, 0.439, 1.351)
    }
    vase(p, dir * 3.998, 1.939)
    const x = dir * 2.574
    turn(
      p,
      x,
      -1.418,
      2.208,
      [
        [0.31, 0],
        [0.31, 0.196, 34],
        [0.244, 0.31, 35],
        [0.208, 0.452, 34],
        [0.204, 4.094, 35],
        [0.333, 4.358, 34],
        [0.366, 4.54, 35],
      ],
      14,
    )
    for (const level of [-0.94, 1.33]) block(p, 34, dir * 0.179, level, 0.573, 0.085, 0.07, 0.312)
    rod(34, p(dir * 0.179, -0.94, 0.707), p(dir * 0.179, 1.33, 0.707), 0.049, 8)
  }
  block(p, 32, 0, 0.746, 0.161, 4.553, 4.31, 0.221)
  for (let j = -1.5; j <= 1.5; j++) {
    plate(p, uv(1792 + 64 * (j + 1.5), 1152, 64, 128), j * 0.977, 0.142, 0.287, 0.93, 3.081)
    trim(p, 34, j * 0.977, 0.142, 0.344, 0.978, 3.17, 0.092, 0.164)
    block(p, 34, j * 0.977, -1.106, 0.393, 0.971, 0.366, 0.081)
  }
  plate(p, room(0), 0, 2.161, 0.302, 3.908, 0.666)
  trim(p, 34, 0, 2.161, 0.394, 4.04, 0.782, 0.08, 0.168)
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.971
    block(p, 34, x, 2.887, 0.816, 0.221, 0.192, 1.49)
    orb(p, 22, x, 2.637, 1.373, 0.137, 0.192, 0.137, 5, 9)
  }
  for (const [y, h, d, m] of [
    [3.05, 0.17, 2.839, 35],
    [3.216, 0.125, 2.911, 21],
    [3.539, 0.549, 2.938, 44],
    [3.916, 0.199, 3.027, 35],
  ]) {
    block(p, m, 0, y, d * 0.5, 31.79, h, d)
  }
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 2; i++)
      ripple(p, dir * 9.913, 3.541, 2.998, 11.694, 7, i ? -0.134 : 0.134, i ? 19 : 21)
    block(p, 21, dir * 9.956, 3.899, 3.041, 11.811, 0.052, 0.067)
  }
  block(p, 44, 0, 4.011, 2.853, 8.32, 1.538, 0.479)
  plate(p, uv(0, 1408, 512, 128), 0, 4.031, 3.11, 8.279, 1.521)
  block(p, 16, 0, 3.235, 3.115, 8.35, 0.087, 0.1)
}
export function oceanView() {
  const p = frame(-22.74, 0, -23, Math.PI / 2)
  for (let i = -2; i <= 2; i++) {
    const k = Math.abs(i)
    bay(p, i, [6.48, 6.08, 6.47][k], [19.023, 17.812, 13.964][k], [0.77, 0.375, 0][k])
  }
  lobby(p)
}
