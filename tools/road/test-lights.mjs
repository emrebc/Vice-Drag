// The game recentres the world around the driver. These two GLB inspectors
// move the camera instead, so translate each real light back into world space.
import { lightCount, streetlight, streetlightShape } from '../../src/streetlights.ts'
export function roadLights(distance, sections) {
  return Array.from({ length: lightCount }, (_, i) => {
    const { position, intensity } = streetlight(i, distance)
    position[2] -= distance
    if (position[2] > 0 || position[2] < -192 * sections) intensity.fill(0)
    return { ...streetlightShape(i), position, intensity }
  })
}
