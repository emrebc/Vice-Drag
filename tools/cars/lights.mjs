// RaySynapse optics.slang reads the rear running light from the emission
// map and independent brake LEDs from the metallic channel of a second map.
import sharp from 'sharp'
import { KHRMaterialsClearcoat, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
import { signatures, diodePitch, lensProfile } from './signatures.mjs'

const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}
const pulse = (x, width) => Math.exp((-x * x) / (width * width))
const srgb = (x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * clamp(x) ** (1 / 2.4) - 0.055))
const byte = (x) => Math.max(0, Math.min(255, Math.round(x)))
// Vertical crop of the projected lens atlas. Most of the body has no lamps.
const lensSpan = (id) => (id === 'scania' ? 2320 : ['sprinter', 'ranger'].includes(id) ? 2060 : 1920)
const crops = {
  sultan: [760, 475, 1000, 635],
  hellcat: [860, 610, 1000, 810],
  taxi: [985, 582, 999, 585],
  golf: [792, 560, 1005, 762],
  q7: [1030, 720, 1250, 604],
  ranger: [1180, 835, 1310, 693],
  cx5: [970, 630, 1190, 955],
  sprinter: [1200, 755, 1380, 750],
  scania: [904, 605, 1050, 810],
  r34: [710, 530, 980, 711],
  r35: [970, 611, 1050, 793],
  supra: [696, 491, 889, 701],
  m3gtr: [724, 535, 860, 657],
  '350z': [784, 525, 1223, 690],
  mercedes: [791, 530, 890, 690],
  bmw: [755, 530, 968, 700],
  scirocco: [750, 530, 1280, 700],
  ferrari: [750, 476, 1033, 576],
  aventador: [710, 476, 865, 674],
  porsche: [890, 596, 1015, 424],
  juniper: [721, 574, 1160, 930],
  civic: [809, 560, 1056, 690],
  tucson: [1022, 783, 1235, 1042],
  octavia: [785, 572, 998, 722],
  astra: [907, 626, 1416, 800],
}
async function atlas(doc, id, front, traffic) {
  const [bowlWidth, spread, drlPower] = lensProfile[id]
  const s = signatures[id],
    bounds = crops[id]
  const [top, bottom] = bounds.slice(front ? 0 : 2, front ? 2 : 4)
  const span = lensSpan(id)
  const width = traffic ? 960 : 1920,
    height = Math.ceil(((top - bottom) * width) / span)
  const mm = span / width
  // Narrow centre, faint optical spill in the internal light pipe, black separators.
  function paths(items, color, pitch) {
    return (items || [])
      .map(([w, d, dash]) => {
        const path = (width, alpha, detail, round = false) =>
          '<path d="' +
          d +
          '" opacity="' +
          alpha +
          '" stroke-width="' +
          width +
          '" stroke="' +
          color +
          '" ' +
          (round ? 'stroke-linecap="round" ' : '') +
          (detail ? 'stroke-dasharray="' + detail + '"' : '') +
          '/>'
        if (front) {
          return path(w * 1.65, 0.055, dash) + path(w, 0.53, dash) + path(w * 0.5, 0.98, dash)
        }
        // A single continuous diffuser over closely spaced emitters on the 992.
        if (id === 'porsche') {
          return (
            path(w * 1.45, 0.08) +
            path(w, 0.49) +
            path(w * 0.55, 0.82) +
            path(w * 0.55, 0.45, '0.2 ' + (pitch - 0.2), true)
          )
        }
        // A near-zero on segment with round caps places circular emitters
        // along the actual Bezier length. Keep a dim light guide behind them
        // so the silhouette survives mip filtering in the chase camera.
        const sockets = '0.25 ' + (pitch - 0.25)
        const diameter = Math.min(pitch * 0.63, Math.max(w * 1.04, pitch * 0.49))
        return (
          path(w * 1.15, id === 'aventador' || id === 'juniper' ? 0.105 : 0.072) +
          path(diameter * 1.45, 0.081, sockets, true) +
          path(diameter, 0.71, sockets, true) +
          path(diameter * 0.63, 1, sockets, true)
        )
      })
      .join('')
  }
  const raster = async (items, pitch) => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      height +
      '" viewBox="-' +
      span / 2 +
      ' ' +
      -top +
      ' ' +
      span +
      ' ' +
      height * mm +
      '"><rect x="-' +
      span / 2 +
      '" y="-' +
      top +
      '" width="' +
      span +
      '" height="' +
      height * mm +
      '" fill="black"/><g fill="none" stroke-linejoin="round" stroke-linecap="butt">' +
      [1, -1]
        .map((side) => '<g transform="scale(' + side + ',-1)">' + paths(items, 'white', pitch) + '</g>')
        .join('') +
      '</g></svg>'
    const a = await sharp(Buffer.from(svg)).removeAlpha().greyscale().raw().toBuffer()
    const blur = await sharp(a, { raw: { width, height, channels: 1 } })
      .blur(7 / mm)
      .greyscale()
      .raw()
      .toBuffer()
    return [a, blur]
  }
  const [[strip, diffuse], [secondary, spill]] = await Promise.all([
    raster(front ? s.drl : s.run, diodePitch[id][0]),
    raster(front ? s.amber : s.stop, diodePitch[id][1]),
  ])
  const base = Buffer.alloc(width * height * 3),
    emit = Buffer.alloc(base.length),
    relief = Buffer.alloc(base.length),
    packed = Buffer.alloc(base.length)
  for (let i = 0; i < width * height; i++) {
    const x = Math.abs(((i % width) + 0.5) * mm - span / 2),
      y = top - (Math.floor(i / width) + 0.5) * mm,
      k = i * 3
    const a = strip[i] / 255,
      b = secondary[i] / 255,
      u = diffuse[i] / 255,
      v = spill[i] / 255
    const stria = Math.cos(0.54 * x) * Math.cos(0.63 * y),
      tint = 0.5 + 0.5 * Math.sin(y * 0.108 + x * 0.012)
    const housing = Math.max(a, b, u, v)
    let albedo = (front ? 22 : 32) + 17 * tint + 17 * stria * housing + housing * 89
    let r = front ? albedo * 0.69 : albedo * 1.38,
      g = front ? albedo * 0.83 : albedo * 0.13,
      bl = front ? albedo : albedo * 0.21
    let nx = 0.045 * Math.cos(x * 1.1) * housing,
      ny = 0.065 * Math.sin(y * 0.75) * housing
    let radiance
    if (front) {
      // Projected reflector, recessed black baffle, convex lens and the
      // small bright arc. Keep the return in a separate linear channel.
      let beam = 0,
        trim = 0,
        reflection = 0,
        lens = 0
      for (const [cx, cy, radius, power, halo] of s.bulbs) {
        const dx = (x - cx) / radius,
          dy = (y - cy) / radius
        const l = Math.hypot(dx, dy)
        if (l > 1.14) continue
        const angle = Math.atan2(dy, dx)
        const flute = 0.5 + 0.5 * Math.cos(angle * (radius > 40 ? 26 : 16))
        const lower = smooth(0.4 - dy)
        const sector = 0.12 + 0.65 * lower + 0.47 * pulse(dx - 0.65, 0.17)
        const bezel =
          pulse(l - 0.979, 0.037) * (0.18 + 0.76 * lower) +
          pulse(l - 0.82, 0.11 * bowlWidth) * (0.15 + 0.84 * flute) * sector +
          pulse(l - 0.679, 0.035) * (0.28 + 0.52 * (1 - lower))
        const arc = pulse(l - 0.49, 0.051) * smooth(0.58 + dy)
        const glint = pulse(dx + 0.22, 0.18) * pulse(dy - 0.32, 0.047)
        const meniscus = pulse(l - 0.54, 0.052) * lower
        const glass = 0.22 * arc + 0.3 * meniscus + 0.78 * glint + 0.05 * pulse(l, 0.52)
        reflection = Math.max(reflection, bezel * 0.93 * sector * bowlWidth + 0.16 * meniscus)
        lens = Math.max(lens, smooth((0.74 - l) * 7))
        // Surrounds are silver in direct light. In shadow the warm
        // reflector picks up a small contribution from the arc.
        r = 12 + 198 * bezel + 97 * glass
        g = 17 + 182 * bezel + 154 * glass
        bl = 26 + 164 * bezel + 221 * glass
        nx = dx * (l > 0.65 ? -0.38 : 0.81)
        ny = -dy * (l > 0.65 ? -0.38 : 0.81)
        if (halo) trim = Math.max(trim, 0.13 * pulse(l - 0.877, 0.051) * smooth((0.78 - dy) / 0.21))
        // Sub-30 mm lenses still have to resolve across a handful of pixels.
        const core = Math.max(0.13, 5 / radius)
        const pupil = pulse(Math.hypot(dx / spread, dy * 1.16), core)
        const prism = pulse(dy + 0.04, 0.036) * pulse(dx, 0.34 * spread)
        beam = Math.max(
          beam,
          power * (pupil + 0.058 * pulse(l, 0.292) + 0.08 * prism) +
            0.083 * glint +
            0.013 * arc +
            0.039 * meniscus,
        )
      }
      // Keep a smoked insert around the guide rather than a flat white bar.
      const guide = drlPower * (0.052 * a + 0.0015 * u) * (1 + 0.12 * stria)
      radiance = beam + guide * (1 - 0.92 * lens) + trim
      packed[k] = 255
      packed[k + 1] = byte(183 - 71 * lens + 29 * reflection)
      packed[k + 2] = byte(255 * reflection)
      // LaFerrari's rear diffuser contains 13 individual diode caps.
      // The source mesh groups these with the headlights. Reserve a central,
      // unused area of that atlas for those caps and keep the draw group.
      if (id === 'ferrari' && x <= 36 && y >= 519 && y <= 635) {
        const row = Math.max(0, Math.min(4, Math.round((y - 536) / 20.65)))
        const dx = x - (x > 10.5 && row ? 21 : 0)
        const distance = Math.hypot(dx, y - 536 - row * 20.65)
        packed[k + 2] = byte(255 * smooth((9 - distance) / 3))
        r = 91
        g = 13
        bl = 18
        radiance = 0
      }
      if (b > 0) {
        r += 170 * b
        g += 39 * b
        bl *= 1 - b * 0.78
      }
    } else {
      let run = (a * 0.98 + u * 0.038) * (1 + 0.055 * stria),
        stop = (b * 0.95 + v * 0.018) * (1 + 0.1 * stria)
      for (const [cx, cy, radius, type] of s.bowls || []) {
        const dx = (x - cx) / radius,
          dy = (y - cy) / radius,
          l = Math.hypot(dx, dy)
        if (l > 1.045) continue
        // Concentric facets are reflective. Only the dedicated guide and diode
        // sockets emit light. Their spacing and inner apertures vary per car.
        const angle = Math.atan2(dy, dx),
          harmonic = Math.cos(angle * (radius > 80 ? 28 : 20))
        const facets = 12 * harmonic + 9 * Math.cos(l * 78) + 10 * stria
        const bezel =
          115 * pulse(l - 0.94, 0.024) +
          88 * pulse(l - 0.53, 0.027) +
          120 * pulse(l - 0.73, 0.17) * Math.max(0, dy)
        const gem = 43 + 52 * l + facets + 32 * dy
        r = gem + bezel
        g = 0.075 * gem + 0.49 * bezel
        bl = 0.117 * gem + 0.47 * bezel
        nx = 0.31 * dx + 0.077 * Math.cos(x * 0.95)
        ny = -0.31 * dy + 0.06 * Math.sin(y * 0.87)
        // Distance to the nearest LED centre on a polar track. This also
        // leaves an actual dark gap between neighbours at the 0/2pi seam.
        const ring = (orbit, count, diameter, phase = 0) => {
          const turn = (angle * count) / (2 * Math.PI) + phase
          const delta = (turn - Math.round(turn)) * ((2 * Math.PI) / count)
          const d = radius * Math.hypot(l - orbit, delta * orbit)
          return 0.85 * smooth((diameter * 0.63 - d) / (diameter * 0.27)) + 0.15 * pulse(d, diameter * 0.59)
        }
        if (type === 'diode') {
          const big = radius > 80
          run = ring(0.746, big ? 22 : 16, big ? 13 : 11) + 0.09 * pulse(l - 0.746, 0.105)
          stop =
            ring(0.435, big ? 14 : 10, big ? 13 : 10, 0.5) + 0.78 * ring(0.186, big ? 6 : 4, big ? 11 : 9)
        } else if (type === 'pipe') {
          const count = id === 'ferrari' ? 18 : radius > 90 ? 26 : 20
          // The GT-R has a central blanking disc and an annular lens.
          // Put the secondary track inside the actual visible annulus.
          const orbit = id === 'r35' ? 0.817 : 0.77
          run = ring(orbit, count, 12) + 0.097 * pulse(l - orbit, 0.118) + 0.024 * pulse(l - 0.89, 0.031)
          stop =
            id === 'r35'
              ? ring(0.683, count, 10, 0.5) + 0.29 * ring(orbit, count, 12)
              : ring(0.638, count, 9.5, 0.5) + 0.4 * ring(orbit, count, 12)
        } else if (type === 'ruby') {
          run = ring(0.676, 12, 11) + 0.099 * pulse(l - 0.66, 0.16)
          stop = ring(0.333, 6, 10.4, 0.5) + 0.66 * pulse(l, 0.116) + 0.15 * ring(0.676, 12, 11)
        } else if (type === 'amber') {
          r = gem * 1.88 + bezel
          g = gem * 0.73 + bezel
          bl = gem * 0.12 + bezel
        } else {
          r = g = bl = gem * 1.15 + bezel
        }
      }
      const internal = clamp((r - g - 22) / 150)
      if (id === 'porsche') {
        r *= 0.48
        g *= 0.76
        bl *= 0.78
        stop *= 0.64
      }
      radiance = run + internal * (id === 'porsche' ? 0.0006 : 0.004 + 0.0018 * stria)
      packed[k] = 255
      packed[k + 1] = byte(218 - 53 * housing + stria * 6)
      packed[k + 2] = byte(255 * stop)
    }
    base[k] = byte(r)
    base[k + 1] = byte(g)
    base[k + 2] = byte(bl)
    emit[k] = emit[k + 1] = emit[k + 2] = srgb(radiance)
    relief[k] = byte(128 + nx * 127 * (i % width < width / 2 ? -1 : 1))
    relief[k + 1] = byte(128 + ny * 127)
    relief[k + 2] = byte(255 - 64 * (nx * nx + ny * ny))
  }
  const prefix = front ? 'projector ' : 'rear optics '
  async function texture(name, pixels) {
    const input = sharp(pixels, { raw: { width, height, channels: 3 } })
    const data = await input.png({ compressionLevel: 7, adaptiveFiltering: true }).toBuffer()
    return doc
      .createTexture(prefix + name)
      .setMimeType('image/png')
      .setImage(data)
  }
  return {
    top,
    span: height * mm,
    base: await texture('housing', base),
    emit: await texture('filaments', emit),
    normal: await texture('facets', relief),
    orm: await texture(front ? 'reflector and roughness' : 'brake and roughness', packed),
  }
}
// Two original body meshes have a separate, sizeable daytime light bar.
// Map its lens profile by height and vehicle-space X. The strip shares the
// existing material group so it causes no additional draw submission.
async function daylightBar(doc, id, attr, p, position, material) {
  const tesla = id === 'juniper'
  const width = 960,
    height = tesla ? 96 : 20,
    mm = 2
  const top = tesla ? 882 : 433
  const uv = new Float32Array(position.count * 2)
  for (let j = 0; j < position.count; j++) {
    uv[2 * j] = 0.5 + position.array[j * 3] / 1.92
    uv[2 * j + 1] = Math.max(0.01, Math.min(0.99, (top - 1000 * position.array[j * 3 + 1]) / (mm * height)))
  }
  p.setAttribute('TEXCOORD_0', attr('VEC2', uv))
  const pixels = Buffer.alloc(width * height * 3)
  for (let i = 0; i < width * height; i++) {
    const x = Math.abs(((i % width) + 0.5) * mm - 960),
      y = top - (Math.floor(i / width) + 0.5) * mm
    const centre = tesla ? 755 + 16 * (x / 600) ** 2 + 64 * (x / 870) ** 5.6 : 413
    const delta = y - centre,
      pitch = tesla ? 21 : 25
    const cell = x / pitch - Math.round(x / pitch)
    const chip = pulse(cell, tesla ? 0.26 : 0.2) * pulse(delta, tesla ? 7 : 5.7)
    const pipe = pulse(delta, tesla ? 9 : 5)
    const light = 0.006 + (tesla ? 0.19 : 0.075) * pipe + 0.75 * chip
    pixels[3 * i] = pixels[3 * i + 1] = pixels[3 * i + 2] = srgb(light)
  }
  const png = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer()
  const diodes = doc.createTexture('daylight cells').setImage(png).setMimeType('image/png')
  material
    .setEmissiveTexture(diodes)
    .setBaseColorFactor([0.046, 0.065, 0.09, 1])
    .setMetallicFactor(0.47)
    .setRoughnessFactor(0.2)
}
export function opticalTexture(doc, id, attr, traffic) {
  const cache = {}
  const extension = doc.createExtension(KHRMaterialsEmissiveStrength),
    coat = doc.createExtension(KHRMaterialsClearcoat)
  return async (key, g, material, p) => {
    if (key === 'led') {
      const bar = id === 'juniper' || id === 'r35'
      if (bar) await daylightBar(doc, id, attr, p, g.attributes.position, material)
      material.setEmissiveFactor([0.63, 0.82, 1])
      material.setExtension(
        'KHR_materials_emissive_strength',
        extension.createEmissiveStrength().setEmissiveStrength(bar ? 2.38 : 1.23),
      )
      return
    }
    if (!['head', 'lens', 'tail'].includes(key)) return
    const front = key === 'head'
    const maps = (cache[front] ??= await atlas(doc, id, front, traffic))
    const p3 = g.attributes.position.array,
      uv = new Float32Array(g.attributes.position.count * 2)
    for (let j = 0; j < uv.length / 2; j++) {
      uv[j * 2] = 0.5 + (p3[j * 3] * 1000) / lensSpan(id)
      const y = p3[j * 3 + 1] * 1000
      const diffuser = front && id === 'ferrari' && p3[j * 3 + 2] > 2.35 && y < 400
      uv[j * 2 + 1] = Math.max(0.002, Math.min(0.998, (maps.top - y - (diffuser ? 300 : 0)) / maps.span))
    }
    p.setAttribute('TEXCOORD_0', attr('VEC2', uv))
    material
      .setBaseColorTexture(maps.base)
      .setBaseColorFactor([1, 1, 1, 1])
      .setNormalTexture(maps.normal)
      .setNormalScale(0.61)
      .setEmissiveTexture(maps.emit)
    material.setMetallicRoughnessTexture(maps.orm).setMetallicFactor(1).setRoughnessFactor(0.32)
    const energy = front ? (traffic ? 11 : 17.8) : traffic ? 3.24 : id === 'porsche' ? 2.65 : 4.22
    material.setEmissiveFactor(
      front ? (id === 'supra' || id === 'r34' ? [0.91, 0.95, 1] : [0.74, 0.88, 1]) : [1, 0.004, 0.006],
    )
    material.setExtension(
      'KHR_materials_emissive_strength',
      extension.createEmissiveStrength().setEmissiveStrength(energy),
    )
    material.setExtension(
      'KHR_materials_clearcoat',
      coat.createClearcoat().setClearcoatFactor(0.83).setClearcoatRoughnessFactor(0.095),
    )
  }
}
