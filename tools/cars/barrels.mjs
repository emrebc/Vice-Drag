// Physical cross sections for the 25 families of headlamps. All dimensions
// except the clocking angle are fractions of the machined socket. The bevel
// returns to an exact circle before meeting the cover. The left-hand pieces
// are mirrored, including the clocking of the cutoff shields and reflector.
import assert from 'node:assert/strict'
import { signatures } from './signatures.mjs'

// samples, reflector flutes, bowl depth, half-width, half-height, Lamé
// exponent of the inner shroud, rotation in degrees, upper shade, lower
// shade, horizontal and vertical dimensions of the xenon discharge.
const designs = {
  r34: [56, 14, 1.04, 0.56, 0.56, 2, 0, 0.98, 0.95, 0.8, 0.73],
  r35: [48, 8, 0.85, 0.54, 0.42, 4, 53, 0.84, 0.89, 0.82, 0.91],
  supra: [60, 15, 1.1, 0.51, 0.51, 2, 0, 0.91, 0.98, 0.95, 0.89],
  m3gtr: [64, 16, 0.94, 0.62, 0.62, 2, 0, 0.98, 0.99, 0.78, 0.69],
  '350z': [56, 8, 1.13, 0.56, 0.5, 2, 29, 0.81, 0.96, 0.92, 0.84],
  mercedes: [56, 14, 0.89, 0.58, 0.4, 4, 12, 0.95, 0.93, 1.16, 0.78],
  bmw: [56, 8, 0.92, 0.56, 0.54, 3, 3, 0.83, 0.73, 1, 0.73],
  scirocco: [52, 13, 1.06, 0.6, 0.48, 2, 9, 0.76, 0.95, 0.83, 0.84],
  ferrari: [60, 10, 1.12, 0.54, 0.57, 2, 0, 0.85, 0.84, 0.78, 0.96],
  aventador: [60, 6, 0.89, 0.54, 0.46, 3, 13, 0.95, 0.85, 1.07, 0.8],
  porsche: [56, 8, 0.99, 0.55, 0.55, 2, 0, 1, 1, 0.92, 0.92],
  juniper: [48, 8, 0.86, 0.57, 0.39, 5, 2, 0.92, 0.91, 1.2, 0.76],
  hellcat: [64, 16, 1.14, 0.49, 0.49, 2, 0, 1, 1, 0.89, 0.93],
  sultan: [56, 14, 0.98, 0.61, 0.55, 2, 5, 0.8, 0.98, 0.89, 0.74],
  civic: [40, 10, 0.94, 0.58, 0.41, 3, 14, 0.87, 0.96, 1, 0.78],
  tucson: [40, 8, 0.96, 0.57, 0.45, 4, 19, 0.93, 0.85, 0.94, 0.95],
  octavia: [48, 8, 0.97, 0.55, 0.5, 3, 9, 0.8, 0.78, 1, 0.88],
  astra: [44, 11, 1.06, 0.6, 0.5, 2, 17, 0.85, 0.99, 0.76, 0.73],
  sprinter: [52, 13, 0.95, 0.59, 0.46, 4, 13, 0.89, 0.86, 1.1, 0.77],
  scania: [56, 14, 1.0, 0.56, 0.54, 2, 0, 0.87, 0.9, 0.87, 0.79],
  taxi: [44, 11, 1.12, 0.48, 0.48, 2, 0, 0.97, 0.99, 0.94, 0.89],
  ranger: [48, 12, 1.03, 0.53, 0.5, 3, 0, 0.8, 0.85, 0.91, 0.82],
  golf: [44, 11, 1.04, 0.56, 0.53, 2, 4, 0.81, 0.98, 0.84, 0.91],
  q7: [48, 8, 0.9, 0.56, 0.41, 4, 6, 0.9, 0.91, 1.08, 0.82],
  cx5: [48, 12, 1.07, 0.61, 0.53, 2, 13, 0.81, 0.95, 0.89, 0.87],
}
export function barrel(id, j) {
  const [samples, grooves, depth, width, height, order, twist, brow, sill, spread, rise] = designs[id]
  const [, , nominal, power] = signatures[id].bulbs[j]
  const satellite = id === 'porsche' && j > 0
  // Larger chrome reflector on the high-beam and marker elements. The
  // 911 has four independent rectangular modules around a round dip optic.
  const scale = 0.81 + 0.19 * power
  const angle = (twist * Math.PI) / 180
  return {
    id,
    j,
    samples: satellite ? 40 : samples,
    grooves: satellite ? 8 : grooves,
    depth,
    width: satellite ? 0.51 : width * scale,
    height: satellite ? 0.51 : height * scale,
    order: satellite ? 4 : order,
    ca: Math.cos(angle),
    sa: Math.sin(angle),
    brow,
    sill,
    spread,
    rise,
    nominal: nominal * 0.001,
  }
}

const clamp = (t) => Math.max(0, Math.min(1, t))
const mix = (a, b, t) => a + (b - a) * clamp(t)
export function contour(style, rho, x, y, r) {
  const { id, grooves, width, height, order, ca, sa, brow, sill, nominal, spread, rise } = style
  const u = ca * x + sa * y,
    v = ca * y - sa * x
  const phi = Math.atan2(v, u)
  const radiusOfShroud = 1 / ((Math.abs(u) / width) ** order + (Math.abs(v) / height) ** order) ** (1 / order)
  let shroud = Math.min(radiusOfShroud, (height * (v > 0 ? brow : sill)) / Math.max(0.001, Math.abs(v)))
  // Six relieved flats are internal retaining faces, never a faceted seal.
  if (id === 'aventador') shroud *= 0.94 + 0.06 * Math.cos(6 * phi)
  if (id === 'hellcat' && !style.j) shroud *= 0.86
  const radius =
    rho < 0.553
      ? (rho * shroud) / 0.553
      : mix(shroud, 0.922, (rho - 0.553) / 0.369) + Math.max(0, rho - 0.922)
  // Polished metal flutes end before both smooth collars. Keep the
  // aperture smooth around the entire circumference of the lens.
  const relief =
    rho >= 0.64 && rho <= 0.873
      ? 0.038 * Math.cos(grooves * phi) * Math.sin(((rho - 0.59) * Math.PI) / 0.33)
      : 0

  // Position the existing arc, meniscus and silver return on their own
  // physical rings. This keeps the light guides and the traffic LOD maps
  // untouched. Use the larger X/Y axis when the emitter is a narrow slit.
  const pupil = 0.237 * nominal * Math.hypot(u / spread, v / rise)
  const crown = Math.min(0.54 * nominal, 0.79 * r)
  const texRadius =
    rho < 0.237
      ? (pupil * rho) / 0.237
      : rho < 0.553
        ? mix(pupil, crown, (rho - 0.237) / 0.316)
        : rho < 0.953
          ? mix(crown, 0.953 * r, (rho - 0.553) / 0.4)
          : r * rho
  return { radius, texRadius, relief }
}

// Move the curved ends of the Scania's OEM brush guard back towards the
// bumper, widening the space around the headlights. A continuous warp
// across the rail preserves the inboard mounting plates and tube diameter.
// Inverse transpose of the warp Jacobian keeps the metal reflection smooth.
export function fitGuard(pieces) {
  const p = pieces.find((p) => p.getMaterial().getName() === 'chassisTrim')
  const xyz = p.getAttribute('POSITION').getArray()
  const normals = p.getAttribute('NORMAL').getArray()
  const ramp = (n, lo, hi) => {
    const t = clamp((n - lo) / (hi - lo))
    return [t * t * (3 - 2 * t), (6 * t * (1 - t)) / (hi - lo)]
  }
  let changed = 0
  for (let i = 0; i < xyz.length; i += 3) {
    const side = Math.sign(xyz[i])
    // Only the end loops have all three coordinates in this box. The
    // outer fog light starts above 1.016 m and its tab ends at x=.996.
    if (xyz[i + 1] > 1 || xyz[i + 2] > -2.886) continue
    const [a, da] = ramp(Math.abs(xyz[i]), 0.998, 1.065)
    if (!a) continue
    const dx = 0.104 * side,
      dz = 0.02
    xyz[i] += a * dx
    xyz[i + 2] += a * dz
    const gx = side * da
    const nx = normals[i],
      ny = normals[i + 1],
      nz = normals[i + 2]
    const t = (dx * nx + dz * nz) / (1 + gx * dx)
    const v = [nx - gx * t, ny, nz]
    const len = Math.hypot(...v) || 1
    normals.set(
      v.map((x) => x / len),
      i,
    )
    changed++
  }
  assert.ok(changed > 30, 'Scania guard geometry missing')
}
