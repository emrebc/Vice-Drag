// The clock advances with the rolling start. During pause it holds the exact composition.
export const openingSeconds = 4.8
const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
export function trackingShot(t: number, length: number, aspect: number, high: number, driveFov: number) {
  const arc = smooth(-0.19, 0.95, t)
  const boom = smooth(0.13, 0.99, t)
  const pull = smooth(0, 0.64, t)
  const align = smooth(0.57, 1, t)
  const angle = 2.48 * (1 - arc)
  const distance = length * 0.71 * (1 - pull) + 5.45 * pull + (1.62 + 0.25 * high) * align
  const endFov = driveFov
  const wide = 0.77 + Math.max(0, 1.45 - aspect) * 0.74
  return {
    x: -Math.sin(angle) * distance,
    z: Math.cos(angle) * distance,
    y: 0.48 + 1.99 * boom,
    focusY: 0.51 + 0.16 * pull - 0.52 * align,
    focusZ: -length * 0.27 * (1 - pull) - 16 * align * align,
    fov: wide + (endFov - wide) * align,
  }
}
