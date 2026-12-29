import { bayStart, bayLength, circuit } from './route.ts'

// The first lamp on the city bank stands farther along the median so it
// clears the sign. The same offset positions the pole in parkway.slang.
export const shoreLampOffset = 17
// Match the four alternating luminaires baked into each 192 m deck.
// Keep each source in the same slot while in sight, including across deck seams.
export const lightCount = 8
const spacing = 48
const span = spacing * lightCount
function smooth(x: number) {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
export function streetlight(i: number, distance: number, showroom = false) {
  const delta = distance - 12 - i * spacing
  // Recycle only far behind the driver. Both ends lie in the dark.
  const anchor = 12 + i * spacing + span * Math.ceil((delta - 52) / span)
  const shore = !showroom && anchor % circuit === bayStart + bayLength + 12
  const z = distance - anchor - (shore ? shoreLampOffset : 0)
  // Fade the displaced light out before its slot is reused 35 m behind us.
  const rear = shore ? smooth((34 - z) / 8) : smooth((44 - z) / 14)
  const power = showroom && (i >= 4 || z !== delta) ? 0 : smooth((z + 314) / 88) * rear
  const position: [number, number, number] = [i % 2 ? 8.727 : -8.727, 8.79, z]
  const intensity: [number, number, number] =
    i % 2 ? [41 * power, 79 * power, 104 * power] : [103 * power, 71 * power, 47 * power]
  return { position, intensity }
}
export function streetlightShape(i: number) {
  return {
    range: 34,
    radius: 0.92,
    direction: [i % 2 ? -0.37 : 0.37, -1, 0] as [number, number, number],
    inner: 0.64,
    outer: 1.39,
  }
}
