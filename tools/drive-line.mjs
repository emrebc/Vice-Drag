// Replay only. The live game has the same lead-in, controls and collision checks.
export const leadFrames = 135,
  frames = leadFrames + 690
export function inputAt(g) {
  const t = g.t
  const target =
    t < 1.42 ? 0 : t < 3.96 ? -2 : t < 5.9 ? 2 : t < 7.24 ? 5.75 : t < 9.1 ? 1.89 : t < 10.6 ? -1.89 : -5.72
  return {
    turn: Math.max(-1, Math.min(1, 0.89 * (target - g.x) - 0.161 * g.vx)),
    gas: +!((t > 2.7 && t < 3.42) || (t > 9.53 && t < 10.14)),
    brake: 0,
    boost: (t > 0.65 && t < 2.44) || (t > 7.88 && t < 9.09),
  }
}
export const replaySeed = 1955
export const replayCar = 12 // Dodge Challenger SRT Hellcat
