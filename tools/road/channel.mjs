import sharp from 'sharp'

// Store each luminous profile on a larger opaque lens. The renderer can
// prefilter the entire diffuser instead of sampling a sub-pixel wire.
async function profile(width, height, light) {
  const pixels = Buffer.alloc(width * height * 3)
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const a = ((i + 0.5) / width) * 2 - 1,
        b = ((j + 0.5) / height) * 2 - 1
      const value = Math.round(255 * Math.min(1, Math.max(0, light(a, b))))
      pixels.fill(value, (j * width + i) * 3, (j * width + i + 1) * 3)
    }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .webp({ lossless: true })
    .toBuffer()
}

// A tied-arch span with an exposed steel box truss. The vertical hangers land
// outside the parapet, leaving all shoulders free.
export async function channel(g) {
  const b = g.box.bind(g),
    rod = g.bar.bind(g)
  const bronze = 0xbd8564,
    dark = 0x344557,
    light = 0xa9b6b1,
    white = 0xffffff
  g.define('Channel bronze', { rough: 0.39, metal: 0.64, emission: 0x2f1710 })
  const [strip, spot] = await Promise.all([
    profile(16, 64, (_, v) => 0.76 * Math.exp(-((v / 0.36) ** 2)) + 0.24 * Math.exp(-((v / 0.66) ** 2))),
    profile(
      96,
      64,
      (u, v) =>
        0.89 * Math.exp(-((u / 0.55) ** 6) - (v / 0.45) ** 2) + 0.11 * Math.exp(-((u / 0.76) ** 4) - (v / 0.68) ** 2),
    ),
  ])
  const lens = { base: 0x33465a, rough: 0.55, metal: 0.1 }
  g.define('Port lights', { ...lens, mask: strip, emission: 0xff9345, strength: 1.39 })
  g.define('Marine cable', { ...lens, mask: strip, emission: 0x28dfc9, strength: 1.48 })
  g.define('Deck spots', { ...lens, mask: spot, emission: 0xffeed7, strength: 0.6 })
  const portals = [3, 11, 21]
  const span = 156,
    mid = -96,
    steps = 24
  const pos = (i) => (i / steps) * 2 - 1,
    top = (i) => 2.51 + 20.52 * (1 - pos(i) ** 2)
  const Z = (i) => mid - 0.5 * span * pos(i)
  const beam = (a, c, r = 0.148, m = 'Channel bronze', t = bronze) => rod(m, t, a, c, r, 8)
  for (const sign of [-1, 1]) {
    const x = 12.54 * sign
    b('Steel', dark, x, 0.42, mid, 0.8, 1.69, 159)
    b('Channel bronze', bronze, x, 1.27, mid, 0.83, 0.18, 159)
    for (const j of [0, steps]) {
      b('Steel', dark, x, 2.47, Z(j), 0.802, 2.58, 4.49)
      b('Channel bronze', bronze, x, 3.78, Z(j), 0.843, 0.19, 4.52)
      for (let h = 0; h < 4; h++) {
        const side = x - sign * 0.465,
          y = 1.81 + h * 0.454,
          a = Z(j) - sign * 1.55,
          c = Z(j) + sign * 1.55
        g.quad('Port lights', [side, y - 0.19, a], [side, y - 0.19, c], [side, y + 0.19, c], [side, y + 0.19, a])
      }
    }
    for (let j = 0; j <= steps; j++) {
      const z = Z(j),
        height = top(j),
        a = [x, height, z],
        u = [x, height + 1.47, z]
      if (j < steps) {
        const next = [x, top(j + 1), Z(j + 1)],
          high = [x, top(j + 1) + 1.47, Z(j + 1)]
        beam(a, next, 0.328)
        beam(u, high, 0.22)
        beam(j % 2 ? u : a, j % 2 ? next : high, 0.096, 'Steel', light)
        // Continuous inward face on the bronze side rail. Share every edge.
        const panel = (j, offset, inset = 0.43) => {
          // Terminate the light at the edge of the anchorage, clear of its horizontal fins.
          const point = Math.min(steps - 0.351, Math.max(0.351, j))
          return [x - sign * inset, top(point) + offset, Z(point)]
        }
        const i = sign === 1 ? j + 1 : j,
          k = sign === 1 ? j : j + 1
        g.quad('Port lights', panel(i, -0.38), panel(k, -0.38), panel(k, 0.36), panel(i, 0.36))
        g.quad(
          'Channel bronze',
          panel(i, -0.31, 0.16),
          panel(k, -0.31, 0.16),
          panel(k, -0.38),
          panel(i, -0.38),
          bronze,
        )
        g.quad('Channel bronze', panel(i, 0.36), panel(k, 0.36), panel(k, 0.29, 0.16), panel(i, 0.29, 0.16), bronze)
      }
      beam(a, u, 0.107, 'Steel', light)
      if (j === 0 || j === steps) continue
      b('Steel', dark, x, 1.7, z, 0.735, 0.74, 0.821)
      b('Channel bronze', bronze, x, height, z, 0.713, 0.686, 0.722)
      for (const side of [-1, 1]) {
        const zz = z + side * 0.118
        beam([x, 1.99, zz], [x, height, zz], 0.042, 'Steel', light)
        beam([x, 1.91, zz], [x, 3.17, zz], 0.11, 'Steel', dark)
        beam([x, 3.12, zz], [x, 3.36, zz], 0.115, 'Marine cable', white)
      }
      if (j >= 3 && j <= steps - 3 && j % 2) {
        const other = [-x, top(j + 2), Z(j + 2)]
        if (j < steps - 3) beam(a, other, 0.119, 'Steel', light)
        if (sign === 1) {
          beam([-x, height, z], a, 0.24)
          beam([-x, height + 1.47, z], u, 0.152)
          for (let k = -8; k < 8; k++) {
            const h = k % 2 ? height : height + 1.47
            beam([(k * x) / 8, h, z], [((k + 1) * x) / 8, height * 2 + 1.47 - h, z], 0.068, 'Steel', light)
          }
          // The portals already carry their own light. Recess five downlights in
          // each of the other crossbeams. Keep all visible faces clear of steel.
          if (!portals.includes(j))
            for (let k = -2; k <= 2; k++) {
              const cx = k * 4.8,
                y = height - 0.36
              b('Steel', dark, cx, y, z - 0.165, 1.74, 1.01, 0.39)
              g.quad(
                'Deck spots',
                [cx - 0.85, y - 0.49, z + 0.31],
                [cx + 0.85, y - 0.49, z + 0.31],
                [cx + 0.85, y + 0.49, z + 0.61],
                [cx - 0.85, y + 0.49, z + 0.61],
              )
              for (const side of [-1, 1]) {
                const ax = cx + 0.85 * side
                const a = [ax, y - 0.49, z],
                  b = [ax, y - 0.49, z + 0.31],
                  c = [ax, y + 0.49, z + 0.61],
                  d = [ax, y + 0.49, z]
                if (side > 0) g.quad('Steel', d, c, b, a, dark)
                else g.quad('Steel', a, b, c, d, dark)
              }
              g.quad(
                'Steel',
                [cx - 0.85, y - 0.49, z],
                [cx + 0.85, y - 0.49, z],
                [cx + 0.85, y - 0.49, z + 0.31],
                [cx - 0.85, y - 0.49, z + 0.31],
                dark,
              )
              g.quad(
                'Steel',
                [cx - 0.85, y + 0.49, z + 0.61],
                [cx + 0.85, y + 0.49, z + 0.61],
                [cx + 0.85, y + 0.49, z],
                [cx - 0.85, y + 0.49, z],
                dark,
              )
              // A cast aluminium lip and two clips hold the diffuser below its beam.
              b('Steel', light, cx, y - 0.5, z + 0.16, 1.72, 0.048, 0.35)
              for (const side of [-1, 1]) b('Steel', light, cx + side * 0.77, y + 0.49, z + 0.26, 0.084, 0.13, 0.7)
            }
        }
      }
    }
  }
  // Three swept portals, edged in opal neon with a central gold keystone.
  for (const i of portals) {
    const z = Z(i),
      h = top(i)
    const foot = i === 11 ? 14.8 : 6.26
    const curve = (k) => {
      const q = k / 16
      return [12.54 * q, foot + (h - foot - 0.35) * Math.sqrt(Math.max(0, 1 - q * q)), z]
    }
    for (let k = -16; k < 16; k++) {
      const a = curve(k),
        c = curve(k + 1)
      beam(a, c, 0.247, 'Steel', light)

      if (k % 2 === 0 && Math.abs(k) > 4) beam(a, [a[0], h, z], 0.067)
    }
    beam(curve(16), [12.54, h, z], 0.067)
    // Join the skin of the arch at parametrically identical vertices. The
    // elliptic normal keeps the strip equally wide at its crown and feet.
    const arch = (k, offset, depth = 0.57) => {
      const a = (k * Math.PI) / 96,
        rx = 12.54,
        ry = h - foot - 0.35
      const nx = Math.sin(a) / rx,
        ny = Math.cos(a) / ry,
        q = offset / Math.hypot(nx, ny)
      return [rx * Math.sin(a) + q * nx, foot - 0.14 + ry * Math.cos(a) + q * ny, z + depth]
    }
    for (let k = -48; k < 48; k++) {
      g.quad('Marine cable', arch(k, -0.43), arch(k + 1, -0.43), arch(k + 1, 0.43), arch(k, 0.43))
      // Taper the casing back to the steel tube instead of drawing a floating decal.
      g.quad('Steel', arch(k, -0.18, 0), arch(k + 1, -0.18, 0), arch(k + 1, -0.43), arch(k, -0.43), dark)
      g.quad('Steel', arch(k, 0.43), arch(k + 1, 0.43), arch(k + 1, 0.18, 0), arch(k, 0.18, 0), light)
    }
    for (let k = -3; k <= 3; k++) {
      const len = 0.5 + (3 - Math.abs(k)) * 0.41,
        cx = k * 0.37,
        cy = h - 0.31
      b('Channel bronze', bronze, cx, cy, z + 0.62, 0.35, len + 0.36, 0.23)
      const l = cx - 0.175,
        r = cx + 0.175,
        hi = cy + len / 2 + 0.15,
        lo = cy - len / 2 - 0.15
      // Rotate the same amber profile across each vertical flute.
      const a = z + 0.73,
        v = z + 1.04
      g.quad(
        'Port lights',
        [l, lo, v],
        [r, lo, v],
        [r, hi, v],
        [l, hi, v],
        white,
        [0, 0.18, 0, 0.82, 1, 0.82, 1, 0.18],
      )
      g.quad('Channel bronze', [l, lo, a], [l, lo, v], [l, hi, v], [l, hi, a], bronze)
      g.quad('Channel bronze', [r, lo, v], [r, lo, a], [r, hi, a], [r, hi, v], bronze)
      g.quad('Channel bronze', [l, lo, a], [r, lo, a], [r, lo, v], [l, lo, v], bronze)
      g.quad('Channel bronze', [l, hi, v], [r, hi, v], [r, hi, a], [l, hi, a], bronze)
    }
  }
}
