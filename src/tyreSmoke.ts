import type { Turn } from './route.ts'
import type { Particles, Effect } from 'raysynapse/particles'
import { clamp, type Race } from './race.ts'
import { carPoint } from './carPose.ts'

// Four different eddies. Warp each octave before cutting the edges, so the
// transparent boundary never reveals a disk or a repeating billboard.
function wisps() {
  const size = 128
  const atlas = new ImageData(size * 2, size * 2)
  const field = new Float32Array(65536)
  let state = 5981
  for (let i = 0; i < field.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    field[i] = state / 4294967296
  }
  const smooth = (x: number) => x * x * (3 - 2 * x)
  function noise(x: number, y: number) {
    const u = Math.floor(x),
      v = Math.floor(y)
    const i = u + v * 256
    const a = smooth(x - u),
      b = smooth(y - v)
    return (
      (field[i] * (1 - a) + field[i + 1] * a) * (1 - b) + (field[i + 256] * (1 - a) + field[i + 257] * a) * b
    )
  }
  for (let j = 0; j < atlas.height; j++)
    for (let i = 0; i < atlas.width; i++) {
      const x = (((i % size) + 0.5) * 2) / size - 1,
        y = (((j % size) + 0.5) * 2) / size - 1
      const u = 32 + 80 * Math.floor(i / size) + 2.7 * x,
        v = 32 + 80 * Math.floor(j / size) + 3.4 * y
      const dx = noise(u, v) - 0.5,
        dy = noise(v, u + 7) - 0.5
      const a = u + 1.8 * dy,
        b = v + 1.85 * dx
      const f =
        0.5 * noise(a, b) +
        0.27 * noise(a * 2, b * 2) +
        0.15 * noise(4 * x * 2 + 30 + dx, 4 * y * 3 + 60 + dy) +
        0.08 * noise(x * 17 + 43 + 3 * dx, y * 19 + 74 + 4 * dy)
      const edge = clamp(1 - x * x - y * y, 0, 1)
      const density = smooth(clamp((f - 0.22) * 1.65, 0, 1)) * edge * edge
      const k = (i + j * atlas.width) * 4
      atlas.data[k] = atlas.data[k + 1] = atlas.data[k + 2] = 255
      atlas.data[k + 3] = Math.round(249 * density)
    }
  return atlas
}

export async function tyreSmoke(system: Particles) {
  const smoke = await system.effect({
    capacity: 128,
    nearFade: 2.8,
    brightness: 0.72,
    picture: wisps(),
    particle: {
      radius: 0.285,
      velocityMin: [-0.62, 0.26, 4.3],
      velocityMax: [0.62, 1.06, 7.1],
      minLifetime: 0.205,
      maxLifetime: 0.355,
      drag: 5.6,
      acceleration: [0, 0.95, 0],
    },
    look: { atlas: { columns: 2, rows: 2 }, spin: 2.45 },
    curve: [
      { time: 0, scale: 0.37, color: [0.44, 0.18, 0.16, 0] },
      { time: 0.14, scale: 0.83, color: [0.47, 0.29, 0.32, 0.28] },
      { time: 0.38, scale: 1.39, color: [0.34, 0.37, 0.45, 0.2] },
      { time: 0.69, scale: 2.14, color: [0.29, 0.33, 0.39, 0.078] },
      { time: 1, scale: 2.72, color: [0.26, 0.3, 0.36, 0] },
    ],
  })
  return tyreEmitter(smoke)
}

export function tyreEmitter(smoke: Effect) {
  const emitted = [0, 0]
  let seed = 0
  return {
    smoke,
    clear(visible: boolean) {
      smoke.visible = visible
      seed = emitted[0] = emitted[1] = 0
    },
    frame(g: Race, dt: number, rotate: Turn = (p) => [...p]) {
      if (!g.car.hubs) return
      for (let i = 0; i < 2; i++) {
        const total = Math.floor(122 * g.rearScrub[i])
        const count = total - emitted[i]
        emitted[i] = total
        if (count <= 0) continue
        const [x, , z] = g.car.hubs[i + 2]
        const side = Math.sign(x)
        const at = carPoint(g, x, 0, z)
        // Match tyre suspension. Only lateral and depth displacement follow
        // body rotation. Ground contact stays on the asphalt as the nose dips.
        const contactHeight = 0.076
        for (let j = 0; j < count; j++) {
          const age = ((j + 0.5) / count) * dt
          smoke.burst(rotate([at[0] - age * g.vx, contactHeight, at[2] + age * g.speed * 0.28]), 1, {
            seed: ++seed,
            wind: rotate([side * 0.76, 0.78, clamp(g.speed * 0.51, 9, 32)]),
          })
        }
      }
    },
  }
}
