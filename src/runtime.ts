import type { World } from 'raysynapse/physics'
import type { Race, ModelInfo } from './race.ts'

// Resolve the official distribution from one base so its workers and WASM stay adjacent.
type Runtime = {
  index: typeof import('raysynapse')
  particles: typeof import('raysynapse/particles')
  physics: typeof import('raysynapse/physics')
  input: typeof import('raysynapse/input')
  sound: typeof import('raysynapse/sound')
  save: typeof import('raysynapse/save')
}
export async function runtime<K extends keyof Runtime>(part: K): Promise<Runtime[K]> {
  const moduleURL = new URL('./engine/' + part + '.js', document.baseURI).href
  return import(/* @vite-ignore */ moduleURL)
}

let world: World | undefined
export async function collisionWorld(game: Race) {
  const physics = await runtime('physics')
  world?.dispose()
  const w = (world = await physics.createWorld())
  // The car stays at the physics origin. Traffic queries are in car-local space.
  // Exclude mirrors and a little of each bumper from the contact box.
  const shape = (m: ModelInfo) => w.shape({ box: [m.width - 0.11, 1, m.length - 0.26] })
  w.add(shape(game.car), { motion: 'still' })
  const shapes = game.cars.map(shape)
  game.contact = (a) => {
    const dx = a.x - game.x,
      y = game.yaw,
      c = Math.cos(y),
      s = Math.sin(y)
    return (
      w.overlap(shapes[a.model], {
        position: [dx * c + a.z * s, 0, dx * s - a.z * c],
        rotation: [0, Math.sin((a.yaw - y) / 2), 0, Math.cos((a.yaw - y) / 2)],
      }).length > 0
    )
  }
}
