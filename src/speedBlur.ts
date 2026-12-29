// RaySynapse Finish.shutter measures frames. Express the exposure in seconds
// first, so a long display frame doesn't also produce a longer streak.
export function shutterForSpeed(speed: number, seconds: number, bonnet: boolean) {
  if (seconds <= 0 || seconds > 0.075) return 0
  const t = Math.min(1, Math.max(0, (speed * 3.6 - 115) / 150))
  const exposure = (bonnet ? 0.0054 : 0.0066) * t * t * (3 - 2 * t)
  return Math.min(1.25, exposure / seconds)
}
export function streakLimit(height: number) {
  return Math.max(3, Math.min(12, Math.round((height * 6) / 810)))
}
