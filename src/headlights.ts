// Half cones in radians and on-axis intensity in candela. The short lobe
// crosses traffic, the longer lobe illuminates deck layer 8 only.
export const beamGain = 1.12
export const roadBeam = { range: 78, inner: 0.166, outer: 0.362, radius: 0.43 }
export const shoulderBeam = { range: 28, inner: 0.41, outer: 0.866, radius: 0.42, layers: 5 }
export const trafficBeam = { range: 24, inner: 0.35, outer: 0.635, radius: 0.6 }
export const beamAim = (
  side: number,
  yaw: number,
  pitch: number,
  height: number,
  wide: boolean,
): [number, number, number] => {
  // Aim at the asphalt in front of the car, independently of its bonnet
  // height. Keep the axis down under acceleration and the centre
  // on the right shoulder farther ahead than the left.
  const slope = wide ? 0.161 : height / (side > 0 ? 18.4 : 12.5)
  // Self-levelling linkage retains a little pitch reaction without doubling
  // the ground intersection when the nose lifts under boost.
  const reaction = Math.max(-slope * 0.2, Math.min(slope * 0.2, pitch * 0.28))
  return [-yaw + side * (wide ? 0.235 : 0.076), reaction - slope, -1]
}
