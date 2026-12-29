// Linear body colours. Linear clear-coat reflections stay independent of pigment.
export type Paint = { name: string; rgb: [number, number, number]; contrast: boolean }
const finish = (name: string, r: number, g: number, b: number, contrast = false): Paint => ({
  name,
  rgb: [r, g, b],
  contrast,
})
// The Crown Victoria has a full baked yellow cab livery. Pass it through unchanged.
export const taxiLivery = finish('Taksi sarısı', 1, 1, 1)
export const paints = [
  finish('Okyanus mavisi', 0.037, 0.198, 0.79, true),
  finish('İnci beyazı', 0.872, 0.874, 0.841),
  finish('Kiraz kırmızısı', 0.75, 0.024, 0.049),
  finish('Grafit', 0.131, 0.147, 0.185),
  finish('Turkuaz', 0.015, 0.61, 0.62, true),
  finish('Bakır', 0.838, 0.206, 0.043),
  finish('Buz gümüşü', 0.565, 0.681, 0.784),
  finish('Yarış yeşili', 0.026, 0.246, 0.144),
  finish('Safran sarısı', 0.91, 0.555, 0.041, true),
  finish('Gece moru', 0.201, 0.05, 0.421),
  finish('Şampanya', 0.687, 0.516, 0.326),
  finish('Eflatun', 0.532, 0.168, 0.408, true),
  finish('Deniz köpüğü', 0.215, 0.804, 0.534),
  finish('Bordo', 0.321, 0.019, 0.063),
  finish('Mercan', 0.936, 0.129, 0.108, true),
  finish('Çelik mavisi', 0.094, 0.285, 0.432),
  finish('Fildişi', 0.88, 0.815, 0.636, true),
  finish('Fıstık yeşili', 0.433, 0.633, 0.077),
]
// Preserve the RNG sequence for traffic behaviour. Scan forward if a nearby
// car already wears this colour or another copy of the model has this finish.
type Sample = { z: number; model: number; paint: Paint }
export function choosePaint(car: Sample, traffic: Sample[], roll: number, solid = false) {
  const begin = Math.floor(roll * paints.length)
  let best = paints[begin],
    min = Infinity
  for (let i = 0; i < paints.length; i++) {
    const paint = paints[(begin + i) % paints.length]
    if (solid && paint.contrast) continue
    let score = 0
    for (const other of traffic) {
      if (other.paint !== paint) continue
      if (other === car) {
        score += 1
        continue
      }
      if (other.model === car.model) score += 6
      if (Math.abs(other.z - car.z) < 38) score += 4
    }
    if (score === 0) return paint
    if (score < min) {
      best = paint
      min = score
    }
  }
  return best
}
export function vehicleParameters(paint: Paint, braking: number): [number, number, number, number] {
  const [r, g, b] = paint.rgb
  return [braking, paint.contrast ? -r : r, g, b]
}
