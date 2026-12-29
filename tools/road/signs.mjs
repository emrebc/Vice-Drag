// Hand-drawn guide layout in standard US freeway colours. Open destination and route graphics.
import sharp from 'sharp'
const shell = (w, h, contents) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="green" gradientTransform="rotate(90)">
<stop stop-color="#008759"/><stop offset=".36" stop-color="#00734e"/>
<stop offset="1" stop-color="#005845"/>
</linearGradient>
<linearGradient id="blue" gradientTransform="rotate(90)"><stop stop-color="#073479"/><stop offset="1" stop-color="#194691"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#97e5c0" stop-opacity=".3"/><stop offset="1" stop-color="#97e5c0" stop-opacity="0"/></radialGradient>
</defs>${contents}</svg>`)
const lettering = (x, y, h, txt, extras = '') =>
  `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-weight="700" font-size="${h}" text-anchor="middle" fill="#f9fff2" ${extras}>${txt}</text>`
const shield = (x, y, n, s = 1) => `<g transform="translate(${x},${y}) scale(${s})">
<path d="M-44 -44 Q-24 -38 0 -47 Q24 -38 44 -44 C56 3 42 34 0 48 C-42 34 -56 3 -44 -44Z" fill="url(#blue)" stroke="#fff" stroke-width="6"/>
<path d="M-42 -41 Q-22 -35 0 -44 Q22 -35 42 -41 L45 -18 H-45 Z" fill="#cd3135"/>
${lettering(0, -24, 11, 'INTERSTATE')}${lettering(0, 24, n.length > 2 ? 42 : 50, n)}</g>`
const arrow = (x, y, t = 0) =>
  `<path transform="translate(${x},${y}) rotate(${t})" d="M-12 -40 H12 V1 L51 -13 L52 3 L0 39 L-52 3 L-51 -13 L-12 1Z" fill="#fff"/>`
const guide = (w, h, inner) =>
  shell(
    w,
    h,
    `
<rect width="${w}" height="${h}" fill="url(#green)"/>
<rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="20" fill="none" stroke="#f3fff5" stroke-width="8"/>
${[0.17, 0.5, 0.83].map((q) => `<ellipse cx="${q * w}" cy="${h}" rx="${w * 0.29}" ry="${h * 0.9}" fill="url(#glow)"/>`).join('')}
${inner}`,
  )
const artwork = async (svg) => sharp(svg).removeAlpha().webp({ lossless: true }).toBuffer()

async function panels(g, alternate) {
  const name = alternate ? 'Port Azure' : 'Biscayne Bay'
  const harbour = alternate
    ? `<g transform="translate(104 63)">
    <rect width="149" height="149" rx="13" fill="#194276" stroke="white" stroke-width="5"/>
    <g stroke="white" stroke-linejoin="round" stroke-width="7" fill="none">
      <path d="M42 73V40H106V73M74 40V19M55 19H93 M21 114Q34 102 46 114T71 114T96 114T122 114"/>
      <path d="M46 103L29 82L74 66L119 82L100 103" fill="white"/>
    </g>
    </g>`
    : ''

  const a = guide(
    1152,
    352,
    shield(423, 80, alternate ? '395' : '95', 1.06) +
      lettering(632, 104, 67, alternate ? 'EAST' : 'NORTH', 'letter-spacing="2"') +
      harbour +
      lettering(alternate ? 665 : 576, 228, 110, name) +
      [163, 576, 989].map((q) => arrow(q, 289)).join(''),
  )
  const b = guide(
    768,
    352,
    lettering(384, 122, 90, alternate ? 'Coral Keys' : 'Ocean Drive') +
      lettering(384, 223, 66, alternate ? 'Bridge District' : 'South Beach') +
      arrow(176, 282) +
      arrow(592, 282),
  )
  const c = alternate
    ? shell(
        360,
        104,
        `<rect width="360" height="104" fill="#ffbd36"/>
  <rect x="9" y="9" width="342" height="86" rx="19" stroke="#281b11" stroke-width="7" fill="none"/>
  <text x="180" y="76" font-family="Arial,sans-serif" font-weight="700" font-size="67" text-anchor="middle" fill="#181510">EXIT 5</text>`,
      )
    : guide(360, 104, lettering(180, 77, 67, 'EXIT 2B'))
  // Retroreflective green film keeps a legible colour between street lamps.
  for (const [key, art] of [
    ['Through', a],
    ['Connector', b],
    ['Tab', c],
  ]) {
    const albedo = await artwork(art)
    g.define(key, { albedo, unlit: true })
  }
}
// A real aperture. The lettering is the only front surface in this rectangle.
// Side, back and trim faces share edges, never area, with the printed film.
export function signCase(g, material, color, x, y, z, w, h, back, border, accent = false) {
  const [left, right, bottom, top] = border
  const x0 = x - w / 2,
    x1 = x + w / 2,
    y0 = y - h / 2,
    y1 = y + h / 2
  const l = x0 - left,
    r = x1 + right,
    b = y0 - bottom,
    t = y1 + top
  const steel = (...points) => g.quad('Steel', ...points, color)
  steel([r, b, back], [l, b, back], [l, t, back], [r, t, back])
  steel([l, b, back], [l, b, z], [l, t, z], [l, t, back])
  steel([r, b, z], [r, b, back], [r, t, back], [r, t, z])
  steel([l, t, z], [r, t, z], [r, t, back], [l, t, back])
  steel([l, b, back], [r, b, back], [r, b, z], [l, b, z])
  const face = (x0, x1, y0, y1, tag = 'Steel', tint = color) =>
    g.quad(tag, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], tint)
  face(l, x0, y0, y1)
  face(x1, r, y0, y1)
  if (accent) {
    face(l, r, b, y0 - 0.074)
    face(l, r, y0 - 0.074, y0, 'Teal', 0xffffff)
    face(l, r, y1, y1 + 0.103, 'Rose', 0xffffff)
    face(l, r, y1 + 0.103, t)
  } else {
    face(l, r, b, y0)
    face(l, r, y1, t)
  }
  face(x0, x1, y0, y1, material, 0xffffff)
}
function panel(g, material, x, y, z, w, h, lights) {
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  const x0 = x - w / 2,
    y0 = y - h / 2
  // Connector and exit tab share the 35 mm gap between their printed faces.
  signCase(g, material, 0x778792, x, y, z + 0.026, w, h, z - 0.41, [
    0.034,
    0.034,
    material === 'Tab' ? 0.0175 : 0.034,
    material === 'Connector' ? 0.0175 : 0.034,
  ])
  if (!lights) return
  // Keep the projecting light tray clear of the lettering even on close approach.
  const tray = y0 - 0.16
  b('Steel', 0x475661, x, tray - 0.09, z + 0.441, w + 0.127, 0.111, 0.889)
  b('Steel', 0x92a2b4, x, tray - 0.063, z + 0.92, w + 0.116, 0.084, 0.067)
  for (let k = 0; k < lights; k++) {
    const cx = x0 + (w * (k + 0.5)) / lights
    rod('Steel', 0x89959f, [cx, y0 - 0.015, z - 0.04], [cx, tray - 0.19, z + 1.17], 0.043, 7)
    b('Steel', 0x364654, cx, tray - 0.192, z + 1.155, 0.61, 0.191, 0.258, 0.51)
    b('Sign light', 0xffffff, cx, tray - 0.086, z + 1.109, 0.56, 0.04, 0.201, 0.51)
    b('Sign light', 0xffffff, cx, tray - 0.151, z + 1.31, 0.472, 0.038, 0.045)
  }
  for (let i = 0; i <= lights * 2; i++) {
    const cx = x0 + 0.18 + ((w - 0.36) * i) / (lights * 2)
    b('Steel', 0x778792, cx, y, z - 0.425, 0.064, h + 0.06, 0.091)
  }
}
function gantry(g, z) {
  const rod = g.bar.bind(g),
    b = g.box.bind(g)
  const paint = 0x8294a3
  for (const side of [-1, 1]) {
    const x = 11.92 * side
    b('Steel', 0x445660, x, 1.27, z - 0.91, 0.622, 0.4, 1.981)
    for (const f of [-1, 1]) {
      const t = z - 0.91 + 0.609 * f
      rod('Steel', paint, [x, 1.36, t], [x, 8.89, t], 0.176, 14, 0.164, true)
      for (const y of [1.53, 5.7, 7.059, 8.29])
        rod('Steel', 0x566670, [x, y, t], [x, y + 0.127, t], 0.207, 14)
      rod('Steel', 0xef9642, [x, 1.905, t], [x, 2.56, t], 0.181, 14)
    }
    for (let i = 0; i < 6; i++) {
      const h = 1.5 + i * 1.184
      const a = i % 2 === 0 ? 1 : -1
      rod('Steel', paint, [x, h, z - 0.91 + 0.609 * a], [x, h + 1.184, z - 0.91 - 0.609 * a], 0.061, 6)
    }
    rod('Steel', paint, [x, 8.813, z - 0.31], [x, 8.813, z - 1.51], 0.094, 8)
    b('Pilot', 0xffffff, x, 8.967, z - 0.31, 0.202, 0.163, 0.202)
  }
  for (const depth of [z - 0.31, z - 1.51]) {
    for (const y of [6.859, 8.303]) {
      rod('Steel', paint, [-11.92, y, depth], [11.92, y, depth], 0.129, 12)
    }
    for (let i = 0; i < 20; i++) {
      const x = -11.92 + i * 1.192
      const y = i % 2 === 0 ? 6.859 : 8.303
      rod('Steel', paint, [x, y, depth], [x + 1.192, 15.162 - y, depth], 0.069, 7)
      if (i !== 0 && i % 2 === 0) rod('Steel', 0x798393, [x, 6.859, depth], [x, 8.303, depth], 0.049, 6)
      if (depth > z - 1) rod('Steel', paint, [x, y, depth], [x, y, depth - 1.2], 0.065, 8)
    }
  }
}
export async function directionSigns(g, alternate = false) {
  const z = alternate ? -96 : -51
  await panels(g, alternate)
  g.define('Pilot', { emission: 0xff2319, strength: 3 })
  g.define('Sign light', { emission: 0xffefbb, strength: 2 })
  gantry(g, z - 0.232)
  panel(g, 'Through', -3.8, 7.49, z, 10.61, 3.24, 3)
  panel(g, 'Connector', 5.7, 7.49, z, 7.08, 3.24, 2)
  panel(g, 'Tab', 7.556, 9.63, z, 3.36, 0.97, 0)
}

// A city guide on the fascia of the elevated crossroad.
export async function fascia(g) {
  const art = shell(
    1536,
    132,
    `
    <rect width="1536" height="132" fill="#18223e"/>
    <path d="M5 11 H1531 M5 121 H1531" stroke="#79d6d2" stroke-width="3"/>
    <g fill="none" stroke="#fda1bf" stroke-width="5">
      <path d="M34 66 H236 L268 34 H323 M34 80 H242 L274 48 H323 M1502 66 H1300 L1268 34 H1213 M1502 80 H1294 L1262 48 H1213"/>
    </g>
    ${lettering(768, 95, 77, 'PALM    CAUSEWAY', 'letter-spacing="10"')}
  `,
  )
  const albedo = await artwork(art)
  const mask = await sharp(albedo).greyscale().linear(1.22, -51).webp({ lossless: true }).toBuffer()
  g.define('Fascia', { albedo, rough: 0.45, mask, emission: 0xff9abd, strength: 1.93 })
}

// An original sunset and tidal-wave logo on a recessed, backlit pay-by-plate cassette.
export async function tollSigns(g) {
  const graphics = shell(
    1472,
    300,
    `
  <defs>
   <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff385"/><stop offset=".53" stop-color="#ff8649"/>
    <stop offset="1" stop-color="#ff4485"/>
   </linearGradient>
   <clipPath id="disc"><circle cx="202" cy="141" r="105"/></clipPath>
  </defs>
  <rect width="1472" height="300" fill="#101d35"/>
  <path d="M39 24 H1432 M39 273 H1432" stroke="#43617a" stroke-width="6"/>
  <g clip-path="url(#disc)">
   <rect width="390" height="230" fill="url(#dusk)"/>
   <path d="M68 112H330 M68 137H330 M68 162H330 M68 187H330" stroke="#101d35" stroke-width="6"/>
  </g>
  <path d="M43 218 Q108 139 200 183 T367 147 Q311 224 209 224 Q104 224 43 231Z" fill="#101d35"/>
  <path d="M48 227 Q109 162 199 201 T353 168 M80 251 Q129 196 196 227 T319 218" fill="none" stroke="#44f9e9" stroke-width="11"/>
  <g transform="translate(44 0) skewX(-11)">
   ${lettering(884, 216, 195, 'SUNWAVE', 'letter-spacing="5"')}
  </g>`,
  )
  const extra = shell(
    672,
    216,
    `
   <rect width="672" height="216" fill="#071321"/>
   <path d="M26 25H85 M586 25H645 M26 193H85 M586 193H645" stroke="#55d5e8" stroke-width="6"/>
   ${lettering(336, 98, 75, 'EXPRESS', 'letter-spacing="8"')}
   <text x="336" y="177" font-family="Arial,sans-serif" font-weight="700" font-size="59" text-anchor="middle" letter-spacing="2" fill="#ffbe59">ALL LANES</text>`,
  )
  for (const [name, svg] of [
    ['Through', graphics],
    ['Connector', extra],
  ]) {
    g.define(name, { albedo: await artwork(svg), unlit: true })
  }
}

// One advance guide fastened to the overpass fascia. The edge of town
// is 480 m away, just over a quarter of a mile.
export async function parkwayGuide(g, z) {
  const art = shell(
    1600,
    352,
    '<rect width="1600" height="352" fill="url(#green)"/><rect x="15" y="15" width="1570" height="322" rx="21" fill="none" stroke="#f2f8de" stroke-width="12"/>' +
      shield(183, 176, '95', 2.15) +
      lettering(800, 154, 122, 'Ocean Drive') +
      lettering(800, 284, 110, 'Vice City') +
      '<path stroke="#e0f3df" stroke-width="7" d="M1252 53V299"/>' +
      lettering(1410, 151, 102, '1/4') +
      lettering(1410, 268, 84, 'MILE'),
  )
  g.define('Through', { albedo: await artwork(art), unlit: true })
  signCase(g, 'Through', 0x95a2ae, 0, 7.91, z, 12.5, 2.75, z - 0.19, [0.032, 0.032, 0.032, 0.032])
  for (const x of [-5.65, -2.9, 0, 2.9, 5.65]) {
    g.box('Steel', 0x677078, x, 7.91, z - 0.285, 0.088, 2.94, 0.15)
    for (const h of [7.15, 8.42]) g.box('Steel', 0x6a7686, x, h, z - 0.55, 0.096, 0.12, 0.57)
  }
}
