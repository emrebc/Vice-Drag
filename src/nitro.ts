import type { Race } from './race.ts'
// Streaks follow the vanishing point. Their position is a function of time,
// not a new random pattern per frame. Keep the road and instruments clear.
let level = 0,
  last = 0
export function nitro(r: Race, canvas: HTMLCanvasElement) {
  const dt = Math.max(0, Math.min(0.1, r.t - last))
  if (r.t < last) level = 0
  last = r.t
  level += ((r.boosting ? 1 : 0) - level) * (1 - Math.exp(-dt * (r.boosting ? 19 : 7)))
  if (level < 0.006) {
    if (!canvas.hidden) canvas.hidden = true
    return
  }
  canvas.hidden = false
  const c = canvas.getContext('2d')!
  const peak = r.boosting ? Math.exp(-6 * r.boostTime) : 0
  canvas.style.opacity = String(level * (0.82 + 0.18 * peak))
  c.clearRect(0, 0, 960, 540)
  const x = 480 + 18 * r.yaw,
    y = 230
  for (const side of [-1, 1]) {
    const grad = c.createLinearGradient(x + side * 300, 0, x + side * 480, 0)
    grad.addColorStop(0, 'rgba(0,185,255,0)')
    grad.addColorStop(0.8, 'rgba(20,130,255,.065)')
    grad.addColorStop(1, 'rgba(70,248,255,.29)')
    c.fillStyle = grad
    c.fillRect(side === 1 ? 745 : 0, 0, 215, 540)
    for (let i = 0; i < 23; i++) {
      const phase = (i * 0.618 + side * 0.11 + 3 + r.t * (1.31 + (i % 5) * 0.172)) % 1
      const slope = (((i * 0.38197 + side * 0.173 + 1) % 1) - 0.45) * 1.29
      const a = 281 + phase * phase * 255,
        b = a + 19 + phase * (18 + (i % 7) * 7)
      const fade = Math.sin(phase * Math.PI) ** 2
      c.lineWidth = 0.47 + (i % 3) * 0.31
      c.strokeStyle = 'rgba(155,238,255,' + fade * (0.3 + peak * 0.28) + ')'
      c.beginPath()
      c.moveTo(x + side * a, y + slope * a)
      c.lineTo(x + side * b, y + slope * b)
      c.stroke()
    }
  }
}
