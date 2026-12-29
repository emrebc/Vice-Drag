import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// The source 350Z and R34 have their front wheels posed as if steering during a turn.
// Copy the straight rear assemblies onto the front axle and level the 350Z suspension.
export function reassemble(id, parts) {
  const out = []
  for (const part of parts) {
    const n = Number(part.node.replace('Object_', ''))
    const dupe = (x, y, z) => out.push({ ...part, g: part.g.clone().translate(x, y, z) })
    if (id === '350z') {
      if (n >= 136) continue
      if (n >= 98 && n !== 113) {
        part.g.translate(0, n < 116 || n === 134 ? -0.033 : 0, 0)
        dupe(0, 0, -11.82)
      }
    }
    if (id === 'r34') {
      if (n === 189) part.g.translate(-0.093, 0, 0)
      if (n <= 45 || n === 56 || n === 58 || n === 79) continue
      if ((n >= 47 && n <= 63) || (n >= 155 && n <= 172 && n !== 167) || (n >= 180 && n <= 187))
        dupe(0, 0, -5.33)
    }
    if (id === 'r35') {
      // Replace the early wing and the empty front license plate with the aero package.
      if (n === 29 || n === 35) continue
      if (n >= 66) part.g.translate(0.05, 0, 0)
    }
    if (id === 'supra' && part.key === 7) {
      const ii = part.g.index.array,
        other = [],
        front = []
      for (let j = 0; j < ii.length; j += 3) {
        const list = part.g.attributes.position.getZ(ii[j]) < 0 ? front : other
        list.push(ii[j], ii[j + 1], ii[j + 2])
      }
      out.push({ ...part, key: 25, g: part.g.clone().setIndex(front) })
      part.g.setIndex(other)
    }
    out.push(part)
  }
  return out
}

export function bodyKit(id, add) {
  const box = (key, x, y, z, w, h, d, r = 0.008, pitch = 0, yaw = 0) => {
    const geometry = new RoundedBoxGeometry(w, h, d, 3, r)
    geometry.deleteAttribute('uv')
    add(key, mergeVertices(geometry).rotateX(pitch).rotateY(yaw).translate(x, y, z))
  }
  const tube = (key, path, radius) =>
    add(
      key,
      new T.TubeGeometry(new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p))), 30, radius, 8, false),
    )
  const tip = (x, y, z, r = 0.053) => {
    add('metal', new T.TorusGeometry(r, 0.006, 8, 36).translate(x, y, z))
    add(
      'alloy',
      new T.CylinderGeometry(r, r * 0.96, 0.07, 36, 1, true).rotateX(Math.PI / 2).translate(x, y, z - 0.035),
    )
    add(
      'dark',
      new T.CylinderGeometry(r * 0.92, r * 0.92, 0.02, 36).rotateX(Math.PI / 2).translate(x, y, z - 0.012),
    )
  }
  // Draw the splitter as one curved slab to avoid floating strips under a bumper.
  function lip(key, y, points) {
    const shape = new T.Shape()
    const outline = points.concat(
      points
        .map(([x, z]) => [-x, z])
        .reverse()
        .slice(0, -1),
    )
    for (const [i, [x, z]] of outline.entries()) i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)
    shape.closePath()
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.052,
      bevelSegments: 3,
      bevelSize: 0.007,
      bevelThickness: 0.007,
    })
    g.deleteAttribute('uv')
    add(
      key,
      mergeVertices(g)
        .rotateX(-Math.PI / 2)
        .translate(0, y, 0),
    )
  }
  if (id === '350z') {
    for (const side of [-1, 1]) {
      for (const x of [0.259, 0.385]) tip(side * x, 0.247, 2.105, 0.052)
      // Lower light pods are tilted to follow the curve of the bumper.
      box('trim', side * 0.53, 0.419, 2.072, 0.245, 0.069, 0.029, 0.014, 0, side * 0.337)
      box('tail', side * 0.535, 0.411, 2.085, 0.212, 0.019, 0.015, 0.008, 0, side * 0.337)
      box('backup', side * 0.532, 0.435, 2.085, 0.184, 0.011, 0.015, 0.004, 0, side * 0.337)
      for (let i = 0; i < 4; i++)
        box(
          'carbon',
          side * (0.615 + i * 0.022),
          0.302,
          2.033 - i * 0.014,
          0.013,
          0.074,
          0.044,
          0.006,
          0.14,
          side * 0.6,
        )
    }
  }
  if (id === 'supra') tip(-0.589, 0.241, 2.265, 0.062)
  if (id === 'r34') {
    for (const x of [-0.465, -0.357]) tip(x, 0.351, 2.285, 0.042)
  }
  if (id === 'm3gtr') {
    for (const s of [-1, 1]) {
      box('carbon', s * 0.5, 1.117, 2.009, 0.037, 0.348, 0.127, 0.008, 0.245)
      box('carbon', s * 0.834, 1.255, 2.045, 0.018, 0.147, 0.34, 0.005, -0.13)
      box('red', s * 0.836, 1.255, 2.045, 0.019, 0.014, 0.342, 0.003, -0.13)
      box('carbon', s * 0.833, 0.129, -0.008, 0.112, 0.051, 1.892)
      box('paint', s * 0.825, 0.175, -0.008, 0.087, 0.088, 1.878, 0.022)
      for (const [i, h] of [0.914, 0.898, 0.879, 0.854, 0.827].entries()) {
        box('carbon', s * 0.374, h, -1.24 - i * 0.132, 0.23, 0.041, 0.11, 0.012, -0.145)
        box('dark', s * 0.374, h + 0.016, -1.225 - i * 0.132, 0.202, 0.02, 0.018, 0.006, -0.12)
      }
      for (const x of [0.096, 0.426, 0.631])
        box('carbon', s * x, 0.17, 2.026, 0.018, 0.121, 0.348, 0.006, -0.14)
      for (const x of [0.25, 0.328]) tip(s * x, 0.27, 2.18, 0.036)
      box('trim', s * 0.568, 0.391, 2.177, 0.205, 0.058, 0.026, 0.012, 0, s * 0.17)
      box('red', s * 0.568, 0.397, 2.19, 0.176, 0.021, 0.013, 0.006, 0, s * 0.17)
      box('paint', s * 0.665, 0.201, -1.951, 0.276, 0.11, 0.21, 0.025, 0, s * 0.33)
      box('carbon', s * 0.641, 0.139, -2.024, 0.386, 0.044, 0.226, 0.018, 0, s * 0.35)
    }
    lip('carbon', 0.169, [
      [0, 2.091],
      [0.409, 2.083],
      [0.695, 2.06],
      [0.688, 1.809],
      [0, 1.779],
    ])
    box('carbon', 0, 0.221, 1.933, 1.325, 0.109, 0.292, 0.016)
    box('carbon', 0, 1.267, 2.034, 1.677, 0.038, 0.226, 0.017, -0.12)
    box('carbon', 0, 1.284, 2.142, 1.66, 0.037, 0.017, 0.005, -0.23)
    box('carbon', 0, 0.139, -2.135, 1.097, 0.043, 0.247, 0.015)
    box('paint', 0, 0.186, -2.078, 1.148, 0.071, 0.202, 0.015)
  }
  if (id === 'r35') {
    for (const s of [-1, 1]) {
      box('carbon', s * 0.941, 0.247, 0.026, 0.129, 0.083, 1.993)
      tube(
        'red',
        [
          [s * 0.945, 0.219, -0.964],
          [s * 1.009, 0.214, -0.36],
          [s * 1.008, 0.214, 0.65],
          [s * 0.954, 0.236, 0.994],
        ],
        0.012,
      )
      tube(
        'red',
        [
          [0, 0.254, -2.357],
          [s * 0.43, 0.256, -2.32],
          [s * 0.788, 0.256, -2.192],
          [s * 0.968, 0.259, -1.944],
        ],
        0.012,
      )
      tube(
        'red',
        [
          [0, 0.24, 2.33],
          [s * 0.427, 0.24, 2.318],
          [s * 0.84, 0.246, 2.255],
          [s * 0.947, 0.258, 2.09],
        ],
        0.013,
      )
      for (const x of [0.14, 0.257, 0.354])
        box('carbon', s * x, 0.248, 2.154, 0.019, 0.136, 0.352, 0.006, -0.19)
      box('carbon', s * 0.722, 0.588, 2.215, 0.269, 0.13, 0.079, 0.037, 0, s * 0.268)
      box('red', s * 0.726, 0.608, 2.256, 0.225, 0.029, 0.021, 0.009, 0, s * 0.268)
      box('grey', s * 0.726, 0.557, 2.257, 0.206, 0.015, 0.022, 0.007, 0, s * 0.268)
      for (const [x, z] of [
        [0.493, 2.318],
        [0.627, 2.3],
      ])
        tip(s * x, 0.385, z, 0.056)
      // Twin swan-neck pylons join the trunk to the top of the foil.
      box('carbon', s * 0.496, 1.096, 1.945, 0.062, 0.04, 0.2, 0.009, 0.09)
      box('carbon', s * 0.496, 1.192, 1.921, 0.039, 0.207, 0.089, 0.008, -0.36)
      box('carbon', s * 0.496, 1.29, 1.996, 0.039, 0.05, 0.29, 0.009, -0.12)
      box('carbon', s * 0.496, 1.266, 2.092, 0.042, 0.075, 0.124, 0.012, -0.08)
      box('carbon', s * 0.819, 1.248, 2.115, 0.014, 0.121, 0.272, 0.007, -0.15)
      box('red', s * 0.819, 1.225, 2.118, 0.017, 0.009, 0.267, 0.004, -0.15)
      // Brake ducts and low daytime lights.
      box('carbon', s * 0.687, 0.402, -2.141, 0.291, 0.135, 0.082, 0.027, 0, -s * 0.52)
      box('led', s * 0.687, 0.413, -2.19, 0.234, 0.019, 0.02, 0.007, 0, -s * 0.52)
      for (const [i, h] of [0.969, 0.993, 1.014, 1.028].entries())
        box('carbon', s * 0.784, h, -1.46 + i * 0.108, 0.106, 0.034, 0.077, 0.012, -0.08)
      // Hood intake, set just inside the moulded vents.
      box('carbon', s * 0.34, 0.966, -1.43, 0.14, 0.038, 0.255, 0.017, -0.1)
    }
    box('carbon', 0, 1.245, 2.12, 1.648, 0.035, 0.22, 0.013, -0.12)
    box('red', 0, 1.263, 2.227, 1.625, 0.015, 0.016, 0.004, -0.12)
    box('carbon', 0, 0.298, 2.173, 1.46, 0.057, 0.206, 0.014)
    box('carbon', 0, 0.412, 2.312, 0.278, 0.111, 0.056, 0.024)
    box('red', 0, 0.418, 2.342, 0.194, 0.062, 0.018, 0.008)
    box('carbon', 0, 0.501, -2.282, 0.629, 0.077, 0.086, 0.013)
    add('metal', new T.TorusGeometry(0.046, 0.009, 10, 38).rotateX(-0.213).translate(0, 0.922, 2.299))
    box('metal', 0, 0.922, 2.307, 0.115, 0.021, 0.027, 0.006, -0.204)
    lip('carbon', 0.235, [
      [0, 2.33],
      [0.427, 2.318],
      [0.84, 2.255],
      [0.945, 2.097],
      [0.911, 1.866],
      [0, 1.932],
    ])
    lip('carbon', 0.24, [
      [0, -2.357],
      [0.43, -2.32],
      [0.788, -2.192],
      [0.961, -1.944],
      [0.839, -1.84],
      [0, -1.94],
    ])
  }
}
