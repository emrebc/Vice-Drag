// Downtown's first east-side tower. A rounded wraparound terrace on the two
// visible sides of the glass corner. Reuse the existing non-emissive atlas.
// No random draws here: changing this building must not move its neighbours.
import { box, quad, tri } from './mesh.mjs'
import { balconyCove, terraceTrim } from './loggia.mjs'

export function cornerTerraces({ x, z, w, d, y, step }) {
  const west = x - w / 2
  const south = z + d / 2
  for (const floor of [3, 4, 5, 7, 8, 10, 11]) {
    const level = y + floor * step
    const depth = floor <= 5 ? 2.22 : floor <= 8 ? 1.96 : 1.68
    const span = floor <= 5 ? 13.45 : 10.75
    // Sweep an L-shaped section with a six-segment radius. Each sample
    // carries its own outward normal and inner edge, including the end caps.
    const ribs = []
    function corner(dx, dz, nx, nz) {
      ribs.push((height, out) => [west + dx + nx * out, level + height, south + dz + nz * out])
    }
    corner(0, -span, -1, 0)
    for (let j = 0; j <= 6; j++) {
      const angle = (Math.PI * j) / 12
      corner(0, 0, -Math.cos(angle), Math.sin(angle))
    }
    corner(8.08, 0, 0, 1)
    balconyCove(ribs, depth)
    const rim = (mat, h1, r1, h2, r2) => {
      for (let i = 1; i < ribs.length; i++) {
        const a = ribs[i - 1],
          b = ribs[i]
        // On the curved portion the inner edge converges on one point.
        const arc = i > 1 && i < ribs.length - 1
        if (arc && r1 === 0) tri(mat, a(h1, r1), b(h2, r2), a(h2, r2))
        else if (arc && r2 === 0) tri(mat, a(h1, r1), b(h1, r1), a(h2, r2))
        else quad(mat, a(h1, r1), b(h1, r1), b(h2, r2), a(h2, r2))
      }
    }
    // Recessed soffit, stone edge, smoked glass guard and brushed handrail.
    rim(1, -0.24, 0, -0.24, depth)
    rim(8, -0.24, depth, -0.02, depth)
    rim(15, -0.02, depth, 0.06, depth)
    rim(5, 0.06, depth, 0.06, 0)
    rim(7, 0.06, depth - 0.11, 0.72, depth - 0.11)
    rim(4, 0.98, depth - 0.11, 1.08, depth - 0.11)
    for (const [u, v] of [
      [-span, 0.5 * depth],
      [8.08, 0.5 * depth],
    ]) {
      const face = u > 0
      const cx = west + (face ? u : -v),
        cz = south + (face ? v : u)
      box(1, cx, level + 0.37, cz, face ? 0.15 : depth, 1.22, face ? depth : 0.15)
      box(30, cx, level + 1.025, cz, face ? 0.16 : depth, 0.11, face ? depth : 0.16)
    }
    for (const rib of [ribs[1], ribs[4], ribs[7]]) {
      box(8, ...rib(0.52, depth - 0.1), 0.108, 0.99, 0.108, false)
    }
    for (let j = 1; j <= 4; j++) {
      box(5, west - depth + 0.105, level + 0.52, south - (j * span) / 5, 0.115, 0.98, 0.105, false)
      if (j < 3) box(5, west + j * 2.69, level + 0.52, south + depth - 0.105, 0.105, 0.98, 0.115, false)
    }
  }
  // Shaded drop-off at promenade level. The canopy projects beyond the
  // podium. Pairs of metal blades support a stepped fascia and a dark lip.
  const front = x - 16
  box(1, front - 1.28, 2.64, z, 2.68, 0.39, 15.7)
  box(8, front - 1.28, 2.82, z, 2.82, 0.16, 15.9)
  box(29, front - 2.64, 2.6, z, 0.065, 0.085, 15.72)
  for (const dir of [-1, 1]) {
    const edge = z + dir * 6.74
    for (const offset of [-0.24, 0.24]) {
      box(8, front - 2.12, 0.04, edge + offset, 0.27, 4.84, 0.16, false)
      box(30, front - 2.26, 0.04, edge + offset, 0.045, 4.84, 0.06, false)
    }
    box(1, front - 2.12, -2.08, edge, 0.67, 0.66, 1.14)
    for (let j = 1; j <= 3; j++) {
      box(1, front - 0.14, 0.08, z + dir * j * 1.62, 0.32, 4.96, 0.15, false)
    }
  }
  gardenFront(west, south, y, step)
  terraceTrim(west, south, y, step)
}

// The street and the returning face meet at the south-west balcony column.
// Leave the corner sightline open. Frame each bank of terraces off centre.
function flutedPier(west, south, alongStreet) {
  const panel = (mat, u, mid, reach, width, height, thickness) => {
    if (alongStreet) box(mat, west - reach, mid, south - u, thickness, height, width)
    else box(mat, west + u, mid, south + reach, width, height, thickness)
  }
  const axis = alongStreet ? 15.5 : 10.2
  for (const i of [-1, 0, 1]) {
    const u = axis + i * 1.1
    const base = 5.8
    const cap = i === 0 ? 44.55 : i < 0 ? 41.72 : 39.62
    const span = cap - base
    const depth = i === 0 ? 1.22 : 0.91
    panel(1, u, base + span * 0.5, depth * 0.5, 0.91, span, depth + 0.06)
    panel(30, u, base + span * 0.5, depth, 0.84, span - 0.24, 0.2)
    panel(31, u, base + span * 0.5, depth + 0.11, 0.55, span - 1.04, 0.07)
    panel(15, u, base + span * 0.5, depth + 0.16, 0.33, span - 1.56, 0.05)
  }
}

// Folded pygmy date palm leaves, using the district's existing masked atlas.
// Their phase is local so editing the planters never moves the next building.
function planter(x, y, z, phase, street) {
  const tray = (mat, h, width, depth, height, caps = true) =>
    box(mat, x, y + h, z, street ? depth : width, height, street ? width : depth, caps)
  tray(7, 0.365, 1.42, 0.58, 0.61, false)
  tray(4, 0.7, 1.53, 0.66, 0.1)
  tray(27, 0.74, 1.38, 0.52, 0.055)
  const size = 1.13 + 0.14 * Math.cos(phase * 1.7)
  for (let i = 0; i < 8; i++) {
    const angle = phase + i * 2.399963
    const row = (i % 2) * 0.5,
      length = size * (1.08 + 0.16 * Math.cos(phase + i))
    let prev
    for (let j = 0; j <= 6; j++) {
      const t = j / 6
      const reach = length * (0.2 + 0.72 * t) * t
      const high = 0.76 + size * (t * (1.99 + 0.29 * Math.sin(i * 2 + phase)) - (1.58 - i * 0.14) * t * t)
      const a = angle + 0.25 * t
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const half = length * 0.29
      const section = [-1, 0, 1].map((k) => [
        x + (street ? 0.61 : 1) * dx * reach - k * dz * half,
        y + high - Math.abs(k) * (0.09 + 0.065 * Math.sin(Math.PI * t)) + 0.06 * k * t,
        z + (street ? 1 : 0.61) * dz * reach + k * dx * half,
      ])
      if (prev)
        for (let k = 0; k < 2; k++) {
          quad('fronds', prev[k], section[k], section[k + 1], prev[k + 1], [
            (j - 1) / 6,
            row + (1 - k) * 0.249,
            t,
            row + (2 - k) * 0.249,
          ])
        }
      prev = section
    }
  }
}

function gardenFront(west, south, y, step) {
  flutedPier(west, south, true)
  flutedPier(west, south, false)
  // Sun shades above the full-height window bays. Alternate shallow and
  // deep projections in groups so each set of floors reads from the road.
  for (let floor = 3; floor <= 13; floor++) {
    const depth = floor % 3 === 0 ? 1.08 : 0.73
    box(
      floor % 3 === 0 ? 30 : 5,
      west - depth * 0.5,
      y + floor * step - 0.19,
      south - 23.64,
      depth,
      0.215,
      12.86,
    )
  }
  for (const floor of [3, 4, 5, 7, 8, 10, 11]) {
    const level = y + step * floor
    const nearCorner = floor % 3 === 1
    const span = floor <= 5 ? 13.45 : 10.75
    planter(west - 0.88, level, south - (nearCorner ? 2.03 : span - 1.36), floor * 1.73, true)
    if ([3, 5, 8].includes(floor))
      planter(west + (floor === 5 ? 2.34 : 6.61), level, south + 0.96, floor * 0.47, false)
    // Recessed amber sconces. No new point lights, bloom layers or draws.
    const z = south - 5.52
    box(1, west - 0.16, level + 1.69, z, 0.36, 1.51, 0.36)
    box(11, west - 0.375, level + 1.69, z, 0.13, 1.23, 0.27)
    box(15, west - 0.46, level + 1.69, z, 0.08, 1.14, 0.22, false)
  }
}
