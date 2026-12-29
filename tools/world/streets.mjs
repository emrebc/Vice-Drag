import { T, pi, c, s, rod, box, quad, tri, outline, wall, slab, add, mix } from './mesh.mjs'

// Outdoor cafés. A real canopy with scalloped panels, radial ribs, stem, round table,
// slatted stools and a lip at the open edges. All measurements are in metres.
export function café(x, z, cloth) {
  const post = [x, -2.4, z],
    top = [x, 0.63, z]
  rod(8, post, top, 0.049, 7)
  rod(2, post, [x, -2.19, z], 0.28, 9)
  const ring = (angle, r, y) => [x + r * c(angle), y, z + r * s(angle)]
  for (let i = 0; i < 12; i++) {
    const a = (i * T) / 12,
      b = ((i + 1) * T) / 12,
      m = i % 2 ? 4 : cloth
    const q = ring(a, 1.17, 0.2),
      r = ring(b, 1.17, 0.2)
    tri(m, top, r, q)
    tri(m, top, q, r)
    quad(m, add(r, [0, -0.17, 0]), add(q, [0, -0.17, 0]), q, r)
    rod(1, add(top, [0, -0.05, 0]), add(q, [0, -0.048, 0]), 0.015, 3)
    tri(4, [x, -1.64, z], ring(b, 0.48, -1.64), ring(a, 0.48, -1.64))
  }
  rod(8, [x, -1.71, z], [x, -1.64, z], 0.48, 12)
  for (let i = 0; i < 3; i++) {
    const a = (T * (i + 0.23)) / 3,
      q = ring(a, 0.69, -2.0)
    rod(8, add(q, [0, -0.4, 0]), q, 0.049, 5)
    box(cloth, ...q, 0.36, 0.07, 0.36)
    for (let k = 0; k < 2; k++) box(cloth, ...ring(a, 0.85, -1.81 + 0.125 * k), 0.33, 0.073, 0.12)
  }
}

function globe(m, x, y, z, r) {
  const p = (t) => [x + r * c(t), y + r * s(t), z]
  for (let i = 0; i < 20; i++) rod(m, p((T * i) / 20), p((T * (i + 1)) / 20), 0.075, 4)
}

// Each hotel is drawn in a local frame. +u projects away from the lobby, +v
// runs along the façade. Keep the side street clear between the buildings.
export function hotelDetails(side, front, z, w, roof, id, accent, tint) {
  const P = (u, h, v) => [side * (front - u), h, z + v]
  const post = (m, u, h, v, depth, height, width) => box(m, ...P(u, h, v), depth, height, width)
  const beam = (m, a, b, r = 0.061) => rod(m, P(...a), P(...b), r, 4)
  const arc = (u, h, v, rx, ry, steps, m, phase = 0, span = T) => {
    const p = (t) => [u, h + ry * s(t), v + rx * c(t)]
    for (let i = 0; i < steps; i++)
      beam(m, p(phase + (i * span) / steps), p(phase + ((i + 1) * span) / steps), 0.093)
  }
  if (id === 0) {
    // Laguna. Cocktail terrace under two deep, striped half-cylinder awnings.
    for (const dir of [-1, 1]) {
      café(side * (front - 1.61), z + dir * 9.46, 10)
      for (let j = 0; j < 10; j++) {
        const v = dir * 9.35 + (j - 4.5) * 0.67
        for (let k = 0; k < 4; k++) {
          const end = (t, l) => P(1.38 * s(t), 0.39 + 1.13 * c(t), v + l * 0.335)
          const a = (k * pi) / 8,
            b = ((k + 1) * pi) / 8
          const q = [end(a, -1), end(a, 1), end(b, 1), end(b, -1)]
          quad(j % 2 === 0 ? 10 : 4, ...q)
          quad(j % 2 === 0 ? 10 : 4, ...q.reverse())
        }
      }
      beam(accent, [1.4, 0.43, dir * 9.35 - 3.36], [1.4, 0.43, dir * 9.35 + 3.36], 0.046)
      for (let j = 0; j < 4; j++) post(14, 0.55, roof - 2.45 - j * 0.47, dir * 8.52, 1.28, 0.13, 10)
    }
  }
  if (id === 1) {
    // Nautilus. A fan of shell ribs with a pearl above the lintel.
    for (let j = 0; j < 17; j++) {
      const t = (j * pi) / 16
      beam(
        j % 2 ? 30 : accent,
        [1.88, roof + 0.66, 0.56 * c(t)],
        [1.88, roof + 0.66 + 4.97 * s(t), 5.9 * c(t)],
        0.11,
      )
    }
    arc(1.91, roof + 0.66, 0, 5.9, 4.97, 24, accent, 0, pi)
    arc(1.93, roof + 0.66, 0, 1.29, 1.29, 14, 22)
    for (const dir of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const h = roof - 2.8 - j * 3.37
        post(2, 0.7, h, dir * 6.2, 1.46, 3.38, 2.6)
        arc(1.46, h, dir * 6.2, 1, 1, 16, j % 2 ? 15 : accent)
      }
  }
  if (id === 2) {
    // Palmetto. Stepped windscreen with a shaded pergola and bronze fins.
    for (let j = 0; j < 11; j++) {
      const v = (j - 5) * 2.15
      post(j % 2 ? 11 : 4, -3.57, roof + 4.19, v, 8, 0.27, 0.36)
      if (j % 5 === 0) post(1, -0.3, roof + 2.09, v, 0.38, 4.1, 0.36)
    }
    for (const dir of [-1, 1]) {
      post(accent, -3.2, roof + 4.43, dir * 10.76, 8.52, 0.099, 0.14)
      for (let j = 0; j < 5; j++) {
        const h = roof + 2.4 - j * 1.5
        post(11, 1.03, 1.6 + h * 0.5, dir * (4.2 + 0.93 * j), 0.91, h, 0.19)
        post(j % 2 ? 14 : accent, 1.51, 1.6 + h * 0.5, dir * (4.2 + 0.93 * j), 0.063, h, 0.067)
      }
    }
    post(2, 0.6, roof + 4.4, 0, 0.38, 0.28, 22)
    café(side * (front - 2.13), z - 10.48, 11)
  }
  if (id === 4) {
    // Marisol. Fan-shaped breeze blocks in two lattices, split-level balconies.
    for (const dir of [-1, 1]) {
      const v = dir * 6.7
      for (let j = 0; j < 7; j++) {
        const h = 2.68 + j * 2.07
        for (let k = -1; k <= 1; k++) {
          const start = [0.99, h, v + k * 1.52]
          for (const q of [-1, 1]) beam(k === 0 ? 13 : 4, start, [0.99, h + 2.07, start[2] + q * 0.77], 0.071)
        }
        post(j % 3 === 0 ? accent : 30, 0.92, h, v, 1.2, 0.13, 5.15)
      }
      for (let j = 1; j <= 4; j++) {
        const y = 1.85 + 3.18 * j
        post(30, 0.85, y, dir * 12.7, 2.31, 0.22, 5.9)
        post(13, 1.95, y + 0.8, dir * 12.7, 0.08, 0.086, 5.9)
        for (let k = 0; k < 4; k++) post(4, 1.95, y + 0.4, dir * 12.7 - 2.8 + k * 1.86, 0.066, 0.82, 0.082)
      }
    }
    arc(1.72, roof + 1.52, 0, 3.9, 3.9, 24, accent, 0, pi)
    for (let j = 0; j < 9; j++) post(22, 1.96, roof + 1.51 + j * 0.31, 0, 0.077, 0.097, 7.14 - j * 0.28)
  }
  if (id === 5) {
    // Capri. Vertical violet frames with a line of inset lozenges, each edges a suite.
    for (const dir of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const v = dir * (6.25 + k * 2.82)
        post(12, 0.74, roof / 2 + 1, v, 1.62, roof, 0.36)
        for (let j = 0; j < 4; j++) {
          const h = 3.42 + 3.18 * j
          for (const delta of [-1, 1]) {
            beam(k === 1 ? accent : 14, [1.59, h - 1.4, v], [1.59, h, v + delta * 0.9])
            beam(k === 1 ? accent : 14, [1.59, h + 1.4, v], [1.59, h, v + delta * 0.9])
          }
        }
      }
    }
  }
  if (id === 7) {
    // Solara. A gold sun clock with projecting hour indices.
    const cy = roof + 2.64
    rod(26, P(1.3, cy, 0), P(1.8, cy, 0), 3.1, 32)
    for (let k = 0; k < 32; k++) {
      const face = (t) => P(1.8, cy + 3.1 * s(t), 3.1 * c(t))
      tri(26, P(1.8, cy, 0), face((k * T) / 32), face(((k + 1) * T) / 32))
    }
    arc(1.85, cy, 0, 3.22, 3.22, 32, accent)
    for (let i = 0; i < 12; i++) {
      const t = (i * pi) / 6
      const ray = (r) => [1.95, cy + r * c(t), r * s(t)]
      beam(22, ray(2.28), ray(2.9), 0.119)
      beam(i % 2 ? accent : 11, ray(3.36), ray(i % 2 ? 4.6 : 4.13), 0.088)
    }
    beam(22, [2.1, cy, 0], [2.1, cy + 1.11, -1.28], 0.103)
    beam(22, [2.1, cy, 0], [2.1, cy + 1.05, 1.87], 0.086)
    for (const dir of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const h = roof - j * 1.12
        post(j % 2 ? 11 : 2, 0.8, h - 0.95, dir * (4.7 + j), 1.84, 2.97, 0.74)
      }
  }
}

export function venue(side, front, z, id) {
  // Pairs of stanchions with slack lines on the entrance walk.
  for (const dir of [-1, 1])
    for (let j = 0; j < 4; j++) {
      const p = [side * (front - 0.56 - j * 0.77), -1.35, z + dir * 2.73]
      rod(15, add(p, [0, -1.05, 0]), p, 0.041, 6)
      box(22, ...p, 0.12, 0.12, 0.12)
      if (!j) continue
      const q = add(p, [side * 0.77, 0, 0]),
        low = add(mix(p, q, 0.5), [0, -0.22, 0])
      rod(6, p, low, 0.036, 4)
      rod(6, q, low, 0.036, 4)
    }
  if (id === 8) {
    café(side * (front - 1.61), z - 9.1, 10)
    café(side * (front - 1.61), z - 12.3, 10)
    // Festoon strings with alternating brass and pink bulbs.
    for (const dir of [-1, 1]) {
      let prev
      for (let j = 0; j <= 17; j++) {
        const a = j / 17
        const p = [side * (front - 1.3), 5.62 - 1.16 * s(pi * a), z + dir * (4.33 + 9.24 * a)]
        if (prev) rod(1, prev, p, 0.025, 3)
        box(j % 3 ? 22 : 21, ...add(p, [0, -0.14, 0]), 0.1, 0.21, 0.1)
        prev = p
      }
    }
  } else {
    // Orbit. A freestanding tilted armillary above the curved nightclub.
    const x = side * (front + 3.4)
    rod(1, [x, 7, z], [x, 11, z], 0.22, 6)
    for (let j = 0; j < 3; j++) {
      const ring = (t) => [x + 3.67 * s(j * 1.1) * c(t), 13.48 + 3.67 * s(t), z + 3.67 * c(j * 1.1) * c(t)]
      for (let i = 0; i < 32; i++) rod([17, 19, 21][j], ring((i * T) / 32), ring(((i + 1) * T) / 32), 0.088, 5)
    }
    globe(22, x, 13.48, z, 1.21)
  }
}

// Between two neighbouring towers on the same side of the boulevard.
export function skywalk(side, z, y) {
  const p = outline(side * 41, z, 5.9, 40, 0.37, 2)
  wall('glass', p, y, 3.47, 0, 0.32, 1 / 39, 1 / 16)
  slab(1, p, y - 0.35, 0.36, true)
  slab(8, p, y + 3.47, 0.41)
  for (let i = 0; i < 10; i++) {
    const a = [side * 37.92, y, z - 20 + i * 4],
      b = add(a, [0, 3.47, 4])
    rod(30, a, b, 0.15, 4)
    rod(8, add(a, [0, 3.47, 0]), add(b, [0, -3.47, 0]), 0.09, 4)
  }
  for (const h of [y - 0.24, y + 3.49]) box(side === 1 ? 17 : 21, side * 37.94, h, z, 0.22, 0.089, 40)
}
