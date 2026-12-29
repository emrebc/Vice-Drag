import { tollSigns, signCase } from './signs.mjs'
import { concrete } from './pavement.mjs'

// Free-flow electronic toll canopy. No physical barriers or islands within the five lanes.
export async function sunwave(g) {
  await tollSigns(g)
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  const white = 0xffffff,
    cream = 0xddd8c1,
    metal = 0x92abbd,
    dark = 0x253242,
    navy = 0x1f3447
  g.define('Toll concrete', { ...(await concrete()), rough: 0.84, emission: 0x132437 })
  g.define('Canopy white', { emission: 0xffe1ac, strength: 2.74 })
  g.define('Canopy blue', { emission: 0x5cdfeb, strength: 1.97 })
  g.define('Amber bulb', { emission: 0xff772d, strength: 2.13 })
  g.define('Transponder', { emission: 0x15ff83, strength: 2.01 })
  const mid = -96
  for (const side of [-1, 1]) {
    const x = side * 12.55
    for (const dz of [-4.82, 4.82]) {
      const z = mid + dz
      b('Toll concrete', cream, x, 0.76, z, 0.863, 2.74, 3.68)
      b('Steel', navy, x, 2.074, z, 0.891, 0.292, 3.89)
      b('Steel', navy, x, 4.067, z, 0.68, 4.4, 1.48)
      for (const k of [-1, 1]) {
        b('Steel', metal, x, 4.08, z + k * 0.73, 0.76, 4.42, 0.187)
        b('Canopy blue', white, x - side * 0.376, 4.166, z + k * 0.76, 0.071, 3.77, 0.061)
        rod('Steel', metal, [x, 4.41, z], [x, 6.21, z + k * 2.59], 0.201, 10)
      }
      for (let h = 0; h < 6; h++) {
        b('Steel', dark, x - side * 0.342, 2.64 + h * 0.53, z, 0.079, 0.193, 0.927)
        b('Amber bulb', white, x - side * 0.378, 2.64 + h * 0.53, z, 0.051, 0.082, 0.779)
      }
    }
    b('Steel', metal, x, 6.408, mid, 0.837, 0.467, 17.02)
    b('Canopy blue', white, x - side * 0.421, 6.39, mid, 0.073, 0.083, 16.95)
    // External comms cabinet and mast.
    b('Steel', metal, x, 7.897, mid + 2.6, 0.794, 1.407, 2.257)
    rod('Steel', dark, [x, 8.49, mid + 2.6], [x, 11.96, mid + 2.6], 0.063, 10)
    for (let j = 0; j < 3; j++) b('Paint', cream, x, 10.35 + j * 0.48, mid + 2.6, 0.854 - 0.16 * j, 0.085, 0.166)
    b('Amber bulb', white, x, 12, mid + 2.6, 0.134, 0.193, 0.134)
  }
  // Layered roof panels, recessed air slots and strip lighting.
  b('Paint', metal, 0, 6.981, mid, 25.94, 0.564, 16.371)
  b('Steel', dark, 0, 7.286, mid, 25.97, 0.085, 16.452)
  for (let j = -7; j <= 7; j++) {
    const z = mid + j * 1.077
    b('Steel', dark, 0, 6.512, z, 25.05, 0.413, 0.126)
    b('Paint', metal, 0, 6.323, z, 25.04, 0.064, 0.221)
    if (j % 2 === 0) for (let k = -2; k <= 2; k++) b('Canopy white', white, k * 4.523, 6.292, z, 3.675, 0.041, 0.149)
  }
  const front = mid + 8.292
  for (const s of [-1, 1]) {
    const z = mid + s * 8.281
    b('Steel', dark, 0, 6.981, z, 25.983, 0.849, 0.316)
    b('Canopy blue', white, 0, 6.723, z + s * 0.174, 25.914, 0.078, 0.064)
    b('Amber bulb', white, 0, 7.258, z + s * 0.174, 25.914, 0.057, 0.064)
    for (let i = -33; i <= 33; i++) b('Steel', metal, i * 0.385, 6.984, z + s * 0.167, 0.088, 0.335, 0.083)
  }
  for (const x of [-7.6, -3.8, 0, 3.8, 7.6]) {
    // Green chevrons and optical reader assembly with a rain hood on each camera.
    for (const k of [-1, 1]) {
      b('Steel', dark, x + k * 0.419, 6.149, front, 0.067, 0.864, 0.154)
      b('Steel', dark, x + k * 0.937, 5.979, front - 0.6, 0.258, 0.872, 0.254)
      b('Paint', cream, x + k * 0.937, 5.636, front - 0.52, 0.378, 0.316, 0.696, -0.189)
      b('Steel', metal, x + k * 0.937, 5.812, front - 0.455, 0.423, 0.069, 0.798, -0.189)
      rod(
        'Rubber',
        dark,
        [x + k * 0.937, 5.596, front - 0.21],
        [x + k * 0.937, 5.553, front - 0.036],
        0.104,
        12,
        0.119,
        true,
      )
      b('Transponder', white, x + k * 1.059, 5.559, front - 0.156, 0.041, 0.032, 0.038)
    }
    b('Steel', metal, x, 5.948, front + 0.213, 1.476, 0.968, 0.265)
    b('Rubber', 0x090f19, x, 5.945, front + 0.352, 1.342, 0.868, 0.065)
    for (const sign of [-1, 1])
      for (let j = 0; j < 2; j++) {
        b(
          'Transponder',
          white,
          x + sign * 0.174,
          5.847 + 0.233 * j,
          front + 0.407,
          0.101,
          0.461,
          0.05,
          0,
          0,
          -sign * 0.948,
        )
      }
    for (const dz of [-4.89, 2.747]) {
      b('Steel', dark, x, 6.238, mid + dz, 1.124, 0.346, 0.876)
      b('Paint', cream, x, 6.023, mid + dz, 0.92, 0.153, 0.786)
      b('Amber bulb', white, x + 0.421, 6.031, mid + dz + 0.399, 0.038, 0.036, 0.026)
    }
  }
  function cassette(tag, x, y, w, h) {
    signCase(g, tag, navy, x, y, front + 0.162, w, h, front - 0.332, [0.1245, 0.1245, 0.102, 0.102])
    for (const s of [-1, 1]) b('Steel', navy, x + s * w * 0.325, y - 1, front - 0.356, 0.239, 1.489, 0.241)
  }
  cassette('Through', 0, 8.801, 11.313, 2.306)
  for (const s of [-1, 1]) cassette('Connector', s * 9.16, 8.501, 5.917, 1.899)
}
