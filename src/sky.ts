import type { SkyPixels } from 'raysynapse'
// A full-sphere radiance map. The narrow signs on the sides and rear are
// reflected in paint even when they are outside the chase camera's view.
export function midnight(): SkyPixels {
  const width = 2560,
    height = width / 2,
    data = new Float32Array(width * height * 3)
  const fract = (x: number) => x - Math.floor(x)
  let seed = 327
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const grain = Float32Array.from({ length: 65536 }, rnd)
  const sample = (x: number, y: number) => grain[(x & 255) + 256 * (y & 255)]
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j
    return (
      ((1 - a) * sample(i, j) + a * sample(i + 1, j)) * (1 - b) +
      b * ((1 - a) * sample(i, j + 1) + a * sample(i + 1, j + 1))
    )
  }
  const frequency = Array.from({ length: 7 }, (_, j) => ({ f: 2 ** j, weight: Math.pow(2, -0.75 * j) }))
  const angles = Array.from({ length: width }, (_, x) => {
    const a = ((x - width / 2) * 2 * Math.PI) / width
    return { a, u: Math.sin(a), v: Math.cos(a), factor: 0.38 + 0.62 * Math.sin(3.5 * a + 0.7) ** 2 }
  })
  const feather = (1.45 * Math.PI * 2) / width
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const { a, u, v, factor } = angles[x],
        h = ((height / 2 - y) * Math.PI) / height,
        i = (y * width + x) * 3
      const horizon = Math.exp(-Math.max(0, h) * 5.5)
      let fb = 0
      for (const { f, weight } of frequency) fb += noise((9 * u + v) * f, 22 * h * f + v * 5) * weight
      const cloud = Math.max(0, fb - 1.05) ** 1.45
      const d = Math.hypot((a + 0.235) * 0.96, h - 0.215)
      const halo = 0.28 * Math.exp(-d * 11) + 0.3 * Math.exp(-d * 47)
      // Filter the edge in angular units before RaySynapse resamples the HDR map.
      const t = Math.min(1, Math.max(0, 0.5 + (0.029 - d) / feather))
      const moon =
        t === 0
          ? 0
          : t * t * (3 - 2 * t) * (1.45 + 1.52 * noise(x * 0.19, y * 0.19) + 0.67 * noise(x * 0.51, y * 0.51))

      const star = rnd() > 0.9992 && h > 0.07 ? 0.21 * rnd() : 0
      const hi = horizon * factor
      let r = 0.006 + 0.09 * hi + 0.205 * cloud * horizon + halo + moon + star
      let g = 0.008 + 0.037 * horizon + 0.058 * cloud + halo * 0.82 + moon * 0.81 + star
      let b = 0.034 + 0.16 * horizon + 0.138 * cloud + halo * 1.1 + moon * 0.63 + star
      if (h < 0.008 + noise(Math.floor(a * 56), 61) * 0.026 && h > -0.02) {
        const lit = fract(a * 137) > 0.62 && fract(h * 124) > 0.57 && noise(x, y) > 0.53 ? 0.15 : 0
        r = 0.034 + lit
        g = 0.033 + 0.54 * lit
        b = 0.085 + 0.45 * lit
      }
      if (h < -0.02) {
        r = 0.013
        g = 0.016
        b = 0.031
      }
      if (Math.abs(a) > 1.34 && h > -0.24 && h < -0.025 && (x % 41 < 6 || y % 93 < 3)) {
        const band = 1.2 + 0.9 * Math.sin(x * 0.3)
        if (a > 0) {
          r = 0.07
          g = band * 0.65
          b = band
        } else {
          r = band
          g = 0.1
          b = band * 0.41
        }
      }
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
    }
  return { width, height, data }
}
