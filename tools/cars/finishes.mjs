import sharp from 'sharp'

// All maps tile. Physical sizes on the car stay the same across different models.
const maps = new Map()
const tau = Math.PI * 2
const positive = (x) => x - Math.floor(x)
function surface(kind, u, v, grain) {
  if (kind === 'paint') {
    // Metallic particles under a continuous, low-roughness clear coat.
    const fleck = grain > 0.88
    const soft = 0.052 * Math.sin(tau * (u * 3 + v * 2)) * Math.cos(tau * (u * 2 - v * 5))
    return [
      fleck ? 255 : 246 + 6 * grain,
      fleck ? 156 : 220 + 26 * grain + 9 * soft,
      fleck ? 255 : 211 + 19 * grain,
      (grain - 0.5) * 0.1 + soft * 0.45,
    ]
  }
  if (kind === 'carbon') {
    // Offset every second strand to create a 2x2 twill.
    const s = (u + v) * 6,
      t = (v - u) * 6
    const warp = (Math.floor(s) - Math.floor(t) + 32) % 4 < 2
    const lane = positive(warp ? s : t)
    const fibre = Math.sin(lane * tau * 5)
    const crest = Math.sin(lane * Math.PI)
    const twill = warp ? 209 : 157
    return [twill + 30 * crest + 9 * fibre, 245 - 70 * crest, warp ? 238 : 185, crest * 0.44 + fibre * 0.025]
  }
  if (kind === 'alloy') {
    const bands = Math.sin(tau * (u * 49 + Math.cos(v * tau) * 0.18)) + Math.sin(tau * u * 13)
    return [239 + 3 * bands + 6 * grain, 205 + 20 * grain + 10 * bands, 239, 0.03 * bands]
  }
  if (kind === 'rubber') {
    const y = positive((v + Math.abs(u - 0.5) * 0.42) * 4)
    const x = positive(u * 4)
    const cut = Math.min(x, 1 - x) < 0.068 || (y < 0.099 && Math.abs(x - 0.5) < 0.34)
    return [cut ? 100 : 222 + 22 * grain, cut ? 250 : 217 + 27 * grain, 0, cut ? -0.68 : 0.08 * grain]
  }
  if (kind === 'glass') {
    const line = Math.abs(positive(v * 20) - 0.5) < 0.036 && u > 0.115 && u < 0.885
    return [line ? 244 : 150, line ? 243 : 183, line ? 116 : 205, 0]
  }
}
async function mapsFor(kind) {
  if (maps.has(kind)) return maps.get(kind)
  const n = kind === 'glass' ? 256 : kind === 'alloy' ? 64 : 128
  const color = Buffer.alloc(n * n * 3),
    orm = Buffer.alloc(n * n * 3),
    normal = Buffer.alloc(n * n * 3)
  const heights = new Float32Array(n * n)
  let seed = 2739
  for (let i = 0; i < n * n; i++) {
    const u = ((i % n) + 0.5) / n,
      v = (Math.floor(i / n) + 0.5) / n
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const [c, r, m, h] = surface(kind, u, v, seed / 4294967296)
    const a = Math.min(255, Math.round(c))
    color.fill(a, i * 3, i * 3 + 3)
    orm[3 * i] = 255
    orm[3 * i + 1] = Math.min(255, Math.round(r))
    orm[3 * i + 2] = m
    heights[i] = h
  }
  const at = (x, y) => heights[((x + n) % n) + n * ((y + n) % n)]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (x + y * n) * 3
      const dx = at(x - 1, y) - at(x + 1, y),
        dy = at(x, y - 1) - at(x, y + 1)
      const scale = 127 / Math.hypot(dx, dy, 1)
      normal[i] = 128 + dx * scale
      normal[i + 1] = 128 + dy * scale
      normal[i + 2] = 128 + scale
    }
  const png = (data) =>
    sharp(data, { raw: { width: n, height: n, channels: 3 } })
      .png({ compressionLevel: 9 })
      .toBuffer()
  const output = await Promise.all([png(color), png(orm), png(normal)])
  maps.set(kind, output)
  return output
}
export async function finish(doc, attr, key, g, material, primitive) {
  const scale = { paint: 0.25, carbon: 0.148, alloy: 0.17, rubber: 0.25, glass: 1.92 }[key]
  if (!scale) return
  const xyz = g.attributes.position.array
  const uv = new Float32Array((xyz.length / 3) * 2)
  for (let i = 0; i < xyz.length / 3; i++) {
    const x = xyz[3 * i],
      y = xyz[3 * i + 1],
      z = xyz[3 * i + 2]
    // Oblique projection avoids UV cuts across continuous body panels.
    let u = (x + 0.58 * z) / scale,
      v = (y - 0.64 * z + 0.11 * x) / scale
    if (key === 'rubber') {
      u = (x + 0.03) / scale
      v = (y + 0.7 * z) / scale
    }
    if (key === 'glass') {
      u = 0.5 + x / 1.92
      v = z > 0.46 ? 1 - (y * 0.79 - z * 0.31) : 0
    }
    uv[2 * i] = u
    uv[2 * i + 1] = v
  }
  primitive.setAttribute('TEXCOORD_0', attr('VEC2', uv))
  const [base, mr, norm] = await mapsFor(key)
  const texture = (label, bytes) =>
    doc
      .createTexture(key + '-' + label)
      .setMimeType('image/png')
      .setImage(bytes)
  material
    .setBaseColorTexture(texture('color', base))
    .setMetallicRoughnessTexture(texture('surface', mr))
    .setRoughnessFactor({ paint: 0.285, alloy: 0.34, carbon: 0.38, rubber: 0.8, glass: 0.145 }[key])
    .setMetallicFactor({ paint: 0.48, alloy: 0.79, carbon: 0.52, rubber: 0.03, glass: 0.37 }[key])
  if (key !== 'glass')
    material
      .setNormalTexture(texture('detail', norm))
      .setNormalScale({ paint: 0.15, alloy: 0.18, carbon: 0.45, rubber: 0.78 }[key])
}

// Stamped letters, registration tab, sunset and palm on a reflective plate.
export async function licensePlate(label, traffic) {
  const side = traffic ? 256 : 512
  const parts = label.split(' ')
  const letters = parts
    .map((word, i) => '<text x="' + (i ? 384 : 128) + '" y="185">' + word + '</text>')
    .join('')
  const screws = [
    [52, 37],
    [460, 37],
    [52, 219],
    [460, 219],
  ]
    .map(
      ([x, y]) =>
        '<g transform="translate(' +
        x +
        ' ' +
        y +
        ')"><circle cy="2" r="10" fill="#35475c"/><circle r="8" fill="url(#metal)"/><path d="M-5 0H5M0 -5V5" stroke="#0d1d34" stroke-width="2"/></g>',
    )
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side / 2}" viewBox="0 0 512 256">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#64cbda"/><stop offset=".32" stop-color="#e3f3ee"/><stop offset=".77" stop-color="#fff5dc"/><stop offset="1" stop-color="#f6928d"/></linearGradient>
 <linearGradient id="metal" x2=".2" y2="1"><stop stop-color="white"/><stop offset=".5" stop-color="#737b87"/><stop offset="1" stop-color="#b5c3d6"/></linearGradient>
 <linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffd440"/><stop offset="1" stop-color="#f65178"/></linearGradient>
 </defs>
 <rect width="512" height="256" rx="12" fill="#16263a"/><rect x="5" y="5" width="502" height="246" rx="14" fill="url(#sky)" stroke="url(#metal)" stroke-width="6"/>
 <rect x="12" y="12" width="488" height="232" rx="11" fill="none" stroke="#eafffd" stroke-width="2"/>
 <circle cx="256" cy="130" r="47" fill="url(#sun)"/>
 <path fill="#fff4e8" d="M204 140H310V144H204ZM204 152H310V158H204ZM204 166H310V175H204Z"/>
 <path fill="#08747b" d="M245 187q20-53 1-83q22 19 14 83M247 104q-18-23-41 8q23-15 41-8q-31 5-21 32q5-22 21-32q25 1 33 21q4-24-33-21q17-24 43-8q-18-25-43 8q2-27-21-23q21 10 21 23Z"/>
 <g fill="#0c3656" text-anchor="middle" font-family="Arial" font-weight="bold">
 <text x="256" y="55" letter-spacing="5" font-size="35" font-style="italic">VICE DRAG</text>
 <text x="256" y="229" letter-spacing="4" font-size="23">SUNSHINE STATE</text>
 <g font-size="129" transform="translate(57 0) scale(.775 1)" letter-spacing="-4" fill="#12334b" stroke="#ffffff" stroke-width="1">${letters}</g>
 </g>
 <rect x="404" y="22" width="37" height="32" rx="3" fill="#ffcd39"/><text x="422" y="46" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="21" fill="#192139">26</text>
 ${screws}</svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}
