import type { Turn } from './route.ts'
import { tyreSmoke } from './tyreSmoke'
import { tailStreaks } from './tailStreaks'
import { exhaust } from './exhaust'
import type { Renderer } from 'raysynapse'
import type { Race, EventKind } from './race.ts'
import { runtime } from './runtime'

// The Highway moves past a fixed chase camera. Positive Z carries sparks
// backwards and away from the point of contact, towards the trailing camera.
export async function effects(renderer: Renderer) {
  const { createParticles } = await runtime('particles')
  const system = await createParticles(renderer)
  const sparks = await system.effect({
    capacity: 160,
    nearFade: 0.8,
    brightness: 11,
    particle: {
      radius: 0.026,
      velocityMin: [-3.3, 0.5, 5],
      velocityMax: [3.3, 4.6, 15],
      minLifetime: 0.09,
      maxLifetime: 0.45,
      acceleration: [0, -12, 0],
    },
    look: { facing: 'streak', streakSeconds: 0.022 },
    curve: [
      { time: 0, scale: 1, color: [1, 0.76, 0.33, 1] },
      { time: 0.36, scale: 0.87, color: [1, 0.32, 0.06, 0.94] },
      { time: 1, scale: 0.23, color: [1, 0.15, 0.018, 0] },
    ],
  })
  const tyres = await tyreSmoke(system)
  const pipes = await exhaust(renderer, system)
  const ribbons = await tailStreaks(system, renderer.camera)
  return {
    ribbons,
    smoke: tyres.smoke,
    event(g: Race, kind: EventKind, side: number, amount = 1, rotate: Turn = (p) => [...p]) {
      if (g.car.cylinders) {
        if (kind === 'pop') pipes.ignite(amount)
        if (kind === 'shift' && g.gas > 0.73) pipes.ignite(0.74)
        if (kind === 'release') pipes.ignite(0.86)
      }
      if (kind === 'wall' || kind === 'impact') {
        sparks.burst(
          rotate([g.x + side * g.car.width * 0.51, 0.43, kind === 'wall' ? 0.4 : -1.35]),
          kind === 'wall' ? 40 : 56,
          { seed: 1 + Math.floor(g.dist * 60) },
        )
      }
    },
    garage() {
      pipes.clear(false)
      ribbons.clear()
      tyres.clear(false)
      sparks.visible = false
    },
    reset() {
      pipes.clear(true)
      ribbons.clear()
      for (let i = 0; i < 8; i++) system.update(0.085)
      tyres.clear(true)
      sparks.visible = true
    },
    frame(g: Race, dt: number, showTails: boolean, rotate: Turn = (p) => [...p]) {
      tyres.frame(g, dt, rotate)
      pipes.frame(g, dt, rotate)
      ribbons.frame(g, dt, showTails, rotate)
      system.update(dt)
    },
  }
}
