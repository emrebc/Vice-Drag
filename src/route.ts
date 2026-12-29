// Road coordinates are distance along the median and signed offset to its
// right. Keep the existing collision/traffic solver in this frame and draw
// everything relative to the player's tangent (including across a loop).
export const tile = 192
const downtown = [0, 1, 2, 3, 1, 0, 2, 1, 3, 2, 0, 3]
export const cityEnd = downtown.length * tile
export const bayStart = cityEnd + 5 * tile
export const bayLength = 10 * tile
export const circuit = bayStart + bayLength + tile
// The waterline stays level. Only the carriageway and its supporting
// structure rise over the shipping channel. Mirrored in parkway.slang.
export const seaLevel = -5.2
export const bridgeRise = 16
export const rampLength = 3 * tile
export function bridgeHeight(along: number) {
  const u = Math.min(1, Math.max(0, Math.min(along, bayLength - along) / rampLength))
  return bridgeRise * u * u * (3 - 2 * u)
}
export function bridgeGrade(along: number) {
  const u = Math.min(along, bayLength - along) / rampLength
  if (u <= 0 || u >= 1) return 0
  return ((along < bayLength / 2 ? 1 : -1) * 6 * bridgeRise * u * (1 - u)) / rampLength
}
export const areas = [
  'Ocean Drive',
  'Biscayne Bay',
  'Downtown',
  'Port Azure',
  'Sawgrass Parkway',
  'Pelican Bay Bridge',
  'Vice City Shores',
]
const first = cityEnd + tile,
  second = first + 3 * tile
const slope = 0.235
export const bendAngle = Math.asin(slope)
const mod = (n: number, m: number) => ((n % m) + m) % m
export function block(i: number) {
  const local = mod(i, circuit / tile)
  return local < downtown.length ? -1 : local - downtown.length
}
export function sector(travel: number) {
  const i = mod(Math.floor((travel + 36) / tile), circuit / tile)
  if (i < downtown.length) return downtown[i]
  return i * tile < bayStart ? 4 : i * tile < bayStart + bayLength ? 5 : 6
}
export function bendAt(index: number) {
  const part = block(index)
  return part === 1 ? slope : part === 4 ? -slope : 0
}

// Matched by shaders/parkway.slang. sin(heading) follows smoothstep, so
// both ends have zero curvature. Integrate cos(heading) through order 6.
function arc(s: number) {
  const u = s / tile,
    f = u * u * (3 - 2 * u),
    k = slope * slope
  const i2 = u ** 5 * (9 / 5 + u * (-2 + (u * 4) / 7))
  const i4 = u ** 9 * (9 + u * (-21.6 + u * (216 / 11 + u * (-8 + (u * 16) / 13))))
  const i6 =
    u ** 13 *
    (729 / 13 + u * (-1458 / 7 + u * (324 + u * (-270 + u * (2160 / 17 + u * (-32 + (u * 64) / 19))))))
  return {
    x: tile * slope * u ** 3 * (1 - u * 0.5),
    forward: s - tile * k * (i2 * 0.5 + k * (i4 * 0.125 + k * i6 * 0.0625)),
    angle: Math.asin(slope * f),
  }
}
const end = arc(tile)
const run = 2 * tile,
  rise = run * slope,
  advance = run * Math.cos(bendAngle)
const shift = 2 * end.x + rise,
  shortened = 4 * tile - 2 * end.forward - advance
function absolute(d: number) {
  const lap = Math.floor(d / circuit),
    s = d - lap * circuit
  let x = lap * shift,
    z = -lap * (circuit - shortened)
  if (s <= first) return { x, z: z - s, angle: 0 }
  z -= first
  if (s < first + tile) {
    const a = arc(s - first)
    return { x: x + a.x, z: z - a.forward, angle: a.angle }
  }
  if (s <= second) {
    const ds = s - first - tile
    return { x: x + end.x + ds * slope, z: z - end.forward - ds * Math.cos(bendAngle), angle: bendAngle }
  }
  x += shift
  if (s < second + tile) {
    const a = arc(second + tile - s)
    return { x: x - a.x, z: z - 2 * end.forward - advance + a.forward, angle: a.angle }
  }
  return { x, z: z - (s - first) + shortened, angle: 0 }
}
export type RoadFrame = { x: number; z: number; yaw: number }
export type Turn = (p: readonly [number, number, number]) => [number, number, number]
// Keep the sky and reflected light fixed. Translate the origin each frame,
// orient every world object by its own tangent and rotate the cockpit with
// the driver. The local frame is useful for camera look-ahead and steering.
export function routeAt(d: number) {
  const base = absolute(d)
  const along = mod(d, circuit) - bayStart
  const height = bridgeHeight(along),
    pitch = Math.atan(bridgeGrade(along))
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  // Nearby vehicles and lamps use their own elevation, including on
  // approach to the crest. The player is always at the render origin.
  const surface = (distance: number) => {
    const at = mod(d + distance, circuit) - bayStart
    return { y: bridgeHeight(at) - height, pitch: Math.atan(bridgeGrade(at)) }
  }
  const c = Math.cos(base.angle),
    s = Math.sin(base.angle)
  const rotate: Turn = ([x, y, z]) => [c * x - s * z, y, s * x + c * z]
  // Rotate in the same order as the car body, pitch then road heading.
  const tangent: Turn =
    pitch === 0
      ? rotate
      : ([x, y, z]) => {
          const forward = y * sp + z * cp
          return [c * x - s * forward, y * cp - z * sp, s * x + c * forward]
        }
  const world = (distance: number, lateral = 0): RoadFrame => {
    const p = absolute(d + distance)
    return {
      x: p.x - base.x + lateral * Math.cos(p.angle),
      z: p.z - base.z + lateral * Math.sin(p.angle),
      yaw: -p.angle,
    }
  }
  const local = (distance: number, lateral = 0): RoadFrame => {
    const p = absolute(d + distance)
    const yaw = base.angle - p.angle
    const dx = p.x - base.x,
      dz = p.z - base.z
    return { x: dx * c + dz * s + lateral * Math.cos(yaw), z: dz * c - dx * s - lateral * Math.sin(yaw), yaw }
  }
  return Object.assign(local, { rotate, tangent, world, surface, height, pitch, yaw: -base.angle })
}
