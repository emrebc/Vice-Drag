// Port Azure. A purpose-built club between two piers, sitting diagonally
// on its own pontoon. The entrance points back at approaching traffic.
import { T, c, s, rod, quad, box, slab, wall, outline } from './mesh.mjs'
import {
  frame,
  block,
  arc,
  turn,
  orb,
  plate,
  trim,
  uv,
  labelUV,
  windowUV,
  signboard,
  tube,
} from './shop-parts.mjs'

function fins(p, side) {
  // Glazed ribs flanking the dance floor. Each projects progressively less.
  for (let i = 0; i < 4; i++) {
    const x = side * (9.74 + i * 1.13),
      h = 14.31 - i * 1.64,
      w = 0.64 - i * 0.28
    block(p, 44, x, h * 0.5 - 1.08, w, 0.96, h + 2.15, 1.84)
    for (let j = 0; j < 3; j++) {
      const v = h * 0.5 - 1.12 - j * 0.15
      block(p, 33, x + side * (j - 1) * 0.266, v, w + 1, 0.211, h + 1.74 - j * 0.38, 0.24)
      block(p, j === 0 ? 17 : 21, x + side * (j - 1) * 0.266, v, w + 1.14, 0.079, h + 1.65 - j * 0.38, 0.065)
    }
    for (let j = 0; j < 3; j++)
      block(p, j === 1 ? 34 : 45, x, h - 0.16 - j * 0.245, w + 0.125, 1.05, 0.154, 2.19)
    orb(p, 22, x, h + 0.135, w + 0.16, 0.155, 0.213, 0.155, 5, 9)
  }
}
function lounge(p, x) {
  // Half-round booth with channel-stitched velvet back and chrome pedestal.
  turn(
    p,
    x,
    -0.9,
    3.46,
    [
      [0.51, 0],
      [0.51, 0.06, 33],
      [0.13, 0.16, 47],
      [0.111, 0.74, 33],
      [0.82, 0.81, 34],
      [0.84, 0.862, 47],
      [0, 0.865, 44],
    ],
    16,
  )
  for (let j = 0; j < 9; j++) {
    const t = -1.21 + j * 0.304
    const booth = frame(x + 1.59 * s(t), -0.9, 3.46 - 1.59 * c(t), -t, p)
    block(booth, 32, 0, 0.2, 0, 0.53, 0.41, 0.82)
    block(booth, 44, 0, 0.5, 0, 0.523, 0.22, 0.87)
    block(booth, 45, 0, 0.906, -0.35, 0.521, 0.834, 0.196)
    block(booth, 34, 0, 1.327, -0.355, 0.526, 0.072, 0.217)
  }
  for (const d of [-1, 1]) {
    const a = frame(x + d * 0.27, -0.035, 3.51, 0, p)
    turn(
      a,
      0,
      0,
      0,
      [
        [0.089, 0],
        [0.021, 0.027, 47],
        [0.016, 0.167, 47],
        [0.121, 0.288, 45],
        [0.123, 0.311, 47],
      ],
      9,
    )
  }
}
function stanchions(p, side) {
  let prev
  for (let j = 0; j < 5; j++) {
    const w = 1.3 + j * 1.08
    const a = [side * 1.96, 0.14, w]
    turn(
      p,
      a[0],
      -0.897,
      w,
      [
        [0.185, 0],
        [0.182, 0.06, 34],
        [0.046, 0.134, 47],
        [0.042, 0.92, 34],
        [0.079, 0.956, 35],
      ],
      8,
    )
    orb(p, 34, ...a, 0.095, 0.098, 0.095, 4, 8)
    if (prev)
      tube(
        p,
        45,
        Array.from({ length: 9 }, (_, i) => [
          a[0],
          0.073 - 0.216 * s((Math.PI * i) / 8),
          prev[2] + (1.08 * i) / 8,
        ]),
        0.04,
        5,
      )
    prev = a
  }
}
function facade(p) {
  for (let i = -4; i <= 4; i++) {
    const x = i * 2.024
    if (Math.abs(i) <= 1) {
      plate(p, uv(1024 + (i + 1) * 256, 1536, 256, 256), x, 1.31, 0.066, 2.018, 4.45)
      for (const d of [-1, 1]) {
        block(p, 32, x + d * 0.967, 1.31, 0.222, 0.081, 4.44, 0.371)
        block(p, 34, x + d * 0.964, 1.31, 0.42, 0.044, 4.399, 0.035)
      }
    } else plate(p, windowUV((Math.abs(i) % 2) + 2), x, 1.31, 0.066, 2.018, 4.45)
    trim(p, i ? 33 : 34, x, 1.31, 0.142, 2.016, 4.45, 0.096, 0.153)
    if (Math.abs(i) <= 1) {
      block(p, 34, x, 0.42, 0.27, 0.076, 1.18, 0.082)
      for (const y of [-0.06, 0.9]) block(p, 34, x, y, 0.193, 0.071, 0.072, 0.19)
    } else {
      block(p, 33, x, 0.28, 0.37, 2.03, 0.117, 0.67)
      block(p, 44, x, -0.36, 0.23, 2.03, 1.171, 0.32)
      for (let j = 0; j < 5; j++) block(p, 45, x - 0.77 + j * 0.386, -0.36, 0.43, 0.24, 0.925, 0.148)
    }
  }
  block(p, 32, 0, 4.55, 0.035, 19.58, 1.94, 0.817)
  for (let i = 0; i < 39; i++) block(p, 44, -8.93 + 0.47 * i, 4.43, 0.48, 0.299, 1.717, 0.14)
  for (const side of [-1, 1]) {
    const x = side * 6.48
    plate(p, labelUV(side === -1 ? 1 : 0), x, 4.534, 0.61, 4.67, 1.557)
    trim(p, 34, x, 4.534, 0.656, 4.81, 1.72, 0.083, 0.112)
    lounge(p, x)
    // Two open-air champagne counters with a brass foot bar and stacked flutes.
    const bar = frame(side * 9.79, -0.899, 4.27, side * -0.48, p)
    block(bar, 44, 0, 0.52, 0, 2.17, 1.04, 0.78)
    block(bar, 34, 0, 1.081, 0, 2.43, 0.092, 0.935)
    block(bar, 21, 0, 0.98, 0.41, 2.2, 0.06, 0.055)
    for (let j = 0; j < 11; j++) block(bar, 33, (j - 5) * 0.2, 0.51, 0.428, 0.094, 0.84, 0.076)
    rod(34, bar(-1, 0.211, 0.64), bar(1, 0.211, 0.64), 0.042, 8)
    for (const k of [-1, 1]) rod(34, bar(k * 0.86, 0.211, 0.4), bar(k * 0.86, 0.211, 0.64), 0.042, 8)
    for (let j = 0; j < 5; j++) {
      turn(
        bar,
        -0.89 + j * 0.252,
        1.127,
        0,
        [
          [0.091, 0],
          [0.094, 0.24, j % 2 ? 41 : 36],
          [0.092, 0.29, 34],
          [0.041, 0.366, 41],
          [0.042, 0.508, 41],
          [0.051, 0.53, 34],
          [0, 0.539, 34],
        ],
        10,
      )
    }
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3 - j; k++) {
        turn(
          bar,
          0.364 + 0.177 * k + 0.088 * j,
          1.128 + 0.2 * j,
          0.145,
          [
            [0.072, 0],
            [0.015, 0.018, 34],
            [0.015, 0.123, 47],
            [0.083, 0.185, 45],
            [0.084, 0.2, 47],
            [0, 0.2, 45],
          ],
          9,
        )
      }
    stanchions(p, side)
    fins(p, side)
    for (const j of [-1, 1]) {
      const u = side * 3.43 + j * 0.236
      turn(
        p,
        u,
        -0.89,
        3.264,
        [
          [0.18, 0],
          [0.18, 0.41, 34],
          [0.096, 0.55, 33],
          [0.096, 4.34, 47],
          [0.231, 4.55, 34],
        ],
        10,
      )
    }
  }
  for (const [y, w, d, m] of [
    [3.68, 8.12, 4.13, 44],
    [3.86, 8.4, 4.23, 17],
    [4, 8.16, 4.11, 32],
    [4.204, 7.98, 4.01, 16],
  ])
    block(p, m, 0, y, d * 0.5, w, 0.145, d)
  for (let j = -4; j <= 4; j++) block(p, 22, j * 0.767, 3.575, 3.41, 0.32, 0.072, 0.19)
}
export function malibu() {
  // Front edge of the pier meets the waterfront promenade at x = 22.
  const platform = outline(40.5, -60, 37.15, 46.4, 2.43, 7)
  slab(33, platform, -2.95, 0.61, true)
  wall(19, outline(40.5, -60, 37.2, 46.43, 2.43, 7), -2.53, 0.11)
  const p = frame(35.41, 0, -59, -0.82)
  const building = frame(35.41, 0, -59, -0.82)
  block(building, 32, 0, 2.58, -8.79, 28.47, 10, 17.58)
  for (const side of [-1, 1]) {
    const wing = frame(side * 14.24, 0, -8.79, (side * Math.PI) / 2, p)
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 2.47
      plate(wing, windowUV(2 + (i % 2)), a, 1.62, 0.04, 2.45, 5.71)
      trim(wing, 33, a, 1.62, 0.115, 2.46, 5.71, 0.163, 0.18)
      for (let j = 0; j < 4; j++) block(wing, j === 2 ? 19 : 44, a, 4.74 + j * 0.67, 0.19, 2.47, 0.226, 0.34)
    }
    for (const y of [-1.67, -1.32, -0.935]) block(wing, 21, 0, y, 0.1, 17.59, 0.092, 0.2)
    // Return the canopy edge along the main roof.
    for (const j of [0, 1, 2])
      block(p, [19, 33, 21][j], side * 14.31, 7.29 + j * 0.24, -8.76, 0.24, 0.164, 17.85)
  }
  block(p, 44, 0, 7.78, -8.71, 28.43, 0.43, 17.86)
  block(p, 33, 0, 8.27, -9.55, 22.73, 0.68, 11.25)
  for (let j = 0; j < 23; j++)
    block(p, j % 4 === 0 ? 33 : 32, (j - 11) * 0.95, 8.66, -9.55, 0.724, 0.155, 11.5)
  block(p, 32, 0, -1.63, 2.982, 23.99, 1.46, 6.2)
  for (let j = 0; j < 8; j++) {
    const h = 1.45 - 0.177 * j
    block(p, 33, 0, -2.35 + h / 2, 6.27 + 0.38 * j, 5.46, h, 0.39)
    block(p, j % 3 === 0 ? 21 : 47, 0, -2.405 + h, 6.461 + 0.38 * j, 5.41, 0.055, 0.046)
  }
  facade(p)
  signboard(p, uv(0, 512, 1024, 512), 0, 9.745, 0.676, 17.556, 8.59, 21)
  for (const k of [-1, 1]) {
    block(p, 33, 0, 9.73 + k * 4.68, 0.18, 18.74, 0.345, 1.16)
    block(p, 17, 0, 9.73 + k * 4.68, 0.807, 18.65, 0.069, 0.114)
    // Sloping blades behind the parapet and a scalloped crown.
    for (let i = 0; i < 7; i++) {
      const x = k * (2.54 + i * 0.997),
        h = 16.72 - i * 0.411
      block(p, 44, x, (h + 7.59) / 2, -1.16, 0.89, h - 7.59, 1.64)
      block(p, i % 2 ? 19 : 21, x, h, -1.16, 0.895, 0.133, 1.65)
    }
  }
  const sphere = frame(0, 16.025, -0.955, 0, p)
  // Offset latitudes make an individual mirror-tile disco ball.
  const at = (a, b, r) => sphere(r * c(b) * s(a), r * s(b), r * c(b) * c(a))
  orb(sphere, 32, 0, 0, 0, 2.184, 2.184, 2.184, 13, 26)
  for (let j = 0; j < 12; j++)
    for (let i = 0; i < 28; i++) {
      const t = ((i + (j % 2) * 0.5) * T) / 28,
        h = ((j - 6) * Math.PI) / 12
      const m = [42, 45, 47, 43, 44, 47, 33, 42, 47, 45, 47][(i * 13 + j * 7 + i * j) % 11]
      quad(
        m,
        at(t, h + 0.014, 2.23),
        at(t + 0.211, h + 0.014, 2.23),
        at(t + 0.211, h + 0.25, 2.23),
        at(t, h + 0.25, 2.23),
      )
    }
  for (const r of [2.6, 3.02]) arc(sphere, r === 2.6 ? 17 : 21, 0, 0, -0.52, r, r, 0.105, 0, Math.PI, 30)
  for (let j = 0; j <= 14; j++) {
    const t = (j / 14) * Math.PI
    const a = (r) => sphere(r * c(t), r * s(t), -0.56)
    rod(j % 2 ? 21 : 22, a(3.28), a(j % 2 ? 3.93 : 4.73), 0.082, 6)
  }
  // Cable rail around the sea edge. Leave the launch and steps open.
  for (const [a, b] of [
    [
      [23, -37.46],
      [57, -37.46],
    ],
    [
      [58.27, -38.8],
      [58.27, -81.63],
    ],
    [
      [57, -82.42],
      [23, -82.42],
    ],
  ]) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.4)
    const mark = (i, y) => [a[0] + ((b[0] - a[0]) * i) / n, y, a[1] + ((b[1] - a[1]) * i) / n]
    for (let i = 0; i <= n; i++) rod(33, mark(i, -2.38), mark(i, -1.31), 0.049, 5)
    for (const y of [-1.33, -1.65, -1.92]) rod(y === -1.33 ? 47 : 33, mark(0, y), mark(n, y), 0.045, 6)
  }
}
