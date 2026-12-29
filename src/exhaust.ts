import type { Turn } from './route.ts'
import { carPoint } from './carPose.ts'
import type { Race } from './race.ts'
import type { Renderer, Vector3Tuple } from 'raysynapse'
import type { Particles } from 'raysynapse/particles'

const pair = (x: number, y: number, z: number): Vector3Tuple[] => [
  [-x, y, z],
  [x, y, z],
]
// In local model space. Keep the single and centre exit cars asymmetric.
const tips: Record<string, Vector3Tuple[]> = {
  r34: [
    [-0.465, 0.351, 2.285],
    [-0.357, 0.351, 2.285],
  ],
  r35: [...pair(0.493, 0.385, 2.318), ...pair(0.627, 0.385, 2.3)],
  supra: [[-0.589, 0.241, 2.265]],
  m3gtr: [...pair(0.25, 0.27, 2.18), ...pair(0.328, 0.27, 2.18)],
  '350z': [...pair(0.259, 0.247, 2.105), ...pair(0.385, 0.247, 2.105)],
  mercedes: [...pair(0.451, 0.297, 2.287), ...pair(0.581, 0.297, 2.26)],
  bmw: [...pair(0.29, 0.307, 2.318), ...pair(0.379, 0.307, 2.306)],
  scirocco: [
    [-0.441, 0.261, 2.044],
    [-0.349, 0.261, 2.051],
  ],
  ferrari: [...pair(0.645, 0.329, 2.236), ...pair(0.755, 0.329, 2.213)],
  aventador: pair(0.082, 0.345, 2.343),
  hellcat: pair(0.562, 0.331, 2.384),
  cheetah: [...pair(0.421, 0.245, 2.181), ...pair(0.509, 0.245, 2.181)],
  sultan: pair(0.535, 0.252, 2.255),
  porsche: pair(0.477, 0.387, 2.199),
}
export async function exhaust(renderer: Renderer, system: Particles) {
  const flash = renderer.addLight({ intensity: [0, 0, 0], range: 2.65, radius: 0.27, layers: 7 })
  const fire = await system.effect({
    capacity: 280,
    brightness: 8.5,
    particle: {
      radius: 0.044,
      velocityMin: [-0.33, -0.28, 2.2],
      velocityMax: [0.33, 0.39, 6.9],
      minLifetime: 0.044,
      maxLifetime: 0.107,
      acceleration: [0, 1.65, 0],
    },
    look: { facing: 'streak', streakSeconds: 0.018 },
    curve: [
      { time: 0, scale: 0.74, color: [0.49, 0.76, 1, 0.96] },
      { time: 0.24, scale: 1.22, color: [1, 0.8, 0.31, 0.98] },
      { time: 0.6, scale: 0.92, color: [1, 0.161, 0.018, 0.84] },
      { time: 1, scale: 0.12, color: [1, 0.01, 0, 0] },
    ],
  })
  // Two draws for the entire car. A cut at each tip keeps neighbouring pipes separate.
  const steps = 8
  const capacity = (steps + 1) * Math.max(...Object.values(tips).map((v) => v.length))
  const core = await system.trail({ capacity, lifetime: 0.2, brightness: 6.2 })
  const haze = await system.trail({ capacity, lifetime: 0.2, brightness: 2.6 })
  function resetJets(visible: boolean) {
    core.clear()
    haze.clear()
    core.visible = haze.visible = visible
  }
  resetJets(false)
  let duration = 0,
    energy = 0,
    rate = 0
  return {
    ignite(strength: number) {
      duration = 0.045 + strength * 0.08
      energy = strength
    },
    clear(enabled: boolean) {
      duration = energy = rate = 0
      fire.visible = enabled
      resetJets(false)
      flash.intensity = [0, 0, 0]
    },
    frame(g: Race, dt: number, rotate: Turn = (p) => [...p]) {
      const outlets = tips[g.car.id]
      const boost = g.boosting && !!outlets
      if (boost || core.visible) resetJets(boost)
      fire.visible = !boost
      const power = boost ? 0.8 + 0.06 * Math.sin(23 * g.t) : energy * Math.min(1, duration * 20)
      if (power <= 0 || !outlets) {
        flash.intensity = [0, 0, 0]
        rate = 0
        return
      }
      rate = boost ? 0 : rate + Math.min(0.034, dt) * 215 * power
      const amount = Math.max(1, Math.floor(rate))
      rate = Math.max(0, rate - amount)
      let centre = 0
      const reach = 0.92 + 0.38 * power
      const dx = Math.sin(g.yaw) * reach,
        dz = Math.cos(g.yaw) * reach
      for (const [i, local] of outlets.entries()) {
        const at = carPoint(g, ...local)
        centre += at[0]
        if (!boost) {
          fire.burst(rotate(at), amount, { seed: 1 + i + 16 * Math.floor(g.t * 120) })
          continue
        }
        // Rebuild from the current pose. Suspension moves the root, but the
        // jet stays level, even during a fast lane change.
        for (let j = 0; j <= steps; j++) {
          const u = j / steps,
            fade = 1 - u
          const pos: Vector3Tuple = rotate([at[0] + dx * u, at[1], at[2] + dz * u])
          core.push(pos, {
            cut: j === 0,
            width: 0.087 * (1 - u * u * 0.92),
            color: [0.055 + 0.52 * fade ** 5, 0.08 + 0.79 * fade ** 2, 1, fade * 0.98],
          })
          haze.push(pos, {
            cut: j === 0,
            width: (0.165 + u * 0.26) * (1 - u * 0.61),
            color: [0.058, 0.16 + 0.33 * fade, 1, 0.43 * fade],
          })
        }
      }
      const k = power * 2.65
      flash.position = rotate([centre / outlets.length, 0.32, g.car.length * 0.5 + 0.36])
      flash.intensity = boost ? [k * 0.094, k * 0.54, k] : [k, k * 0.25, k * 0.041]
      duration = Math.max(0, duration - dt)
    },
  }
}
