import type { Turn } from './route.ts'
import { carPoint } from './carPose.ts'
import type { Particles } from 'raysynapse/particles'
import type { Vector3Tuple } from 'raysynapse'
import { clamp, damp, type Race } from './race.ts'

// Coordinates of one or two lit elements on the right-hand housing, in
// local metres. Do not start the ribbon at the pool of light on the road.
type Socket = [number, number, number?]
const sockets: Record<string, Socket[]> = {
  r34: [
    [0.623, 0.839],
    [0.434, 0.815],
  ],
  r35: [
    [0.696, 0.921],
    [0.486, 0.905],
  ],
  supra: [
    [0.495, 0.784],
    [0.379, 0.784],
  ],
  m3gtr: [
    [0.671, 0.747],
    [0.501, 0.716],
  ],
  '350z': [
    // The wraparound outer diode sits 315 mm forward of the inner one.
    // Mesh ray hits plus 3 mm of clearance beyond the illuminated glass.
    [0.686, 0.825, 1.6911],
    [0.559, 0.74, 2.0063],
  ],
  mercedes: [
    [0.73, 0.835],
    [0.57, 0.784],
  ],
  bmw: [
    [0.683, 0.781],
    [0.513, 0.844],
  ],
  scirocco: [
    [0.747, 0.859],
    [0.611, 0.779],
  ],
  ferrari: [[0.762, 0.705]],
  aventador: [
    [0.762, 0.765],
    [0.555, 0.781],
  ],
  porsche: [
    [0.682, 0.792],
    [0.506, 0.802],
  ],
  cheetah: [
    [0.766, 0.626, 2.162],
    [0.493, 0.626, 2.185],
  ],
  sultan: [
    [0.699, 0.726],
    [0.564, 0.726],
  ],
  hellcat: [
    [0.697, 0.85, 2.328],
    [0.268, 0.872, 2.393],
  ],
  juniper: [
    [0.714, 0.989],
    [0.522, 0.993],
  ],
}
function origin(g: Race, lamp: Socket, side: number): Vector3Tuple {
  const x = lamp[0] * side,
    y = lamp[1]
  if (lamp[2] === undefined) {
    const depth = (g.car.lamps?.rear[2] ?? g.car.length * 0.48) + 0.045
    return [g.x + x + depth * g.yaw, y + x * g.roll - depth * g.pitch, depth - x * g.yaw]
  }
  return carPoint(g, x, y, lamp[2])
}
export async function tailStreaks(system: Particles) {
  const strips = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      system.trail({
        capacity: 10,
        lifetime: 0.2,
        brightness: i % 2 ? 2.15 : 4.7,
      }),
    ),
  )
  let power = 0
  const history: { distance: number; roots: Vector3Tuple[] }[] = []
  function clear() {
    power = 0
    history.length = 0
    for (const line of strips) {
      line.clear()
      line.visible = false
    }
  }
  clear()
  return {
    clear,
    get segments() {
      return strips.reduce((n, l) => n + (l.visible ? l.drawn : 0), 0)
    },
    frame(g: Race, dt: number, enabled: boolean, rotate: Turn = (p) => [...p]) {
      if (!enabled || !g.boosting || dt > 0.11 || g.shake > 0.4) {
        if (power || history.length) clear()
        return
      }
      const speed = clamp((g.speed - 24) / 36, 0, 1)
      power = damp(power, 1, 14, dt)
      const lamps = sockets[g.car.id] ?? [[g.car.width * 0.34, 0.75]]
      const reach = 0.18 + power * (1.92 + speed * 0.37)
      // Previous light positions expressed relative to today's road origin.
      // Interpolate by distance, so high and low frame rates agree on length.
      const roots: Vector3Tuple[] = []
      for (const side of [-1, 1]) for (const lamp of lamps) roots.push(origin(g, lamp, side))
      history.unshift({ distance: g.travel, roots })
      if (history.length > 16) history.pop()
      for (let i = 0; i < strips.length; i++) {
        const l = strips[i],
          inner = i % 4 > 1,
          halo = i % 2 === 1
        const lamp = lamps[+inner]
        l.clear()
        l.visible = !!lamp
        if (!lamp) continue
        const socket = (i < 4 ? 0 : lamps.length) + Number(inner)
        const opacity = power * (inner ? 0.59 : 1) * (halo ? 0.39 : 0.85)
        for (let j = 8; j >= 0; j--) {
          const u = j / 8,
            z = reach * u * (inner ? 0.83 : 1)
          let k = 0
          while (k < history.length - 1 && history[k + 1].distance > g.travel - z) k++
          const near = history[k],
            far = history[k + 1] ?? near
          const share = clamp(
            (near.distance - g.travel + z) / Math.max(0.001, near.distance - far.distance),
            0,
            1,
          )
          const a = near.roots[socket],
            b = far.roots[socket]
          const pos: Vector3Tuple = [
            a[0] + share * (b[0] - a[0]),
            a[1] + share * (b[1] - a[1]),
            a[2] + share * (b[2] - a[2]) + z,
          ]
          // A narrower attachment for the 350Z's small, exposed diodes.
          // Let the bloom widen behind the lens without spilling onto the fender.
          const spread = lamp[2] === undefined ? 1 : 0.32 + 0.68 * Math.min(1, u * 4)
          const width = spread * (halo ? 0.185 : 0.034) * (inner ? 0.79 : 1) * (1 - 0.68 * u)
          l.push(rotate(pos), {
            width,
            color: [1, 0.008 + 0.012 * (1 - u), 0.033 + 0.052 * u, opacity * (1 - u) ** 1.4],
          })
        }
      }
    },
  }
}
