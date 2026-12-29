// Multi-scale road surfacing. The 4K scan of a 30 m square supplies patch seams,
// the 4 m scan supplies aggregate, and the bitumen scan follows each lane.
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const scanRoot = fileURLToPath(new URL('../../.local/road/source/', import.meta.url))
const tau = Math.PI * 2
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const byte = (x) => Math.max(0, Math.min(255, Math.round(x)))
const sqr = (x) => x * x
const bell = (x) => Math.exp(-x * x)
function hash(x, y) {
  let n = (Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)) >>> 0
  n = Math.imul(n ^ (n >>> 15), 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function value(u, v, w, h) {
  const x = u * w,
    y = v * h,
    i = Math.floor(x),
    j = Math.floor(y),
    f = smooth(x - i),
    g = smooth(y - j)
  const x1 = (i + 1) % w,
    y1 = (j + 1) % h
  return (1 - g) * (hash(i, j) * (1 - f) + hash(x1, j) * f) + g * (hash(i, y1) * (1 - f) + hash(x1, y1) * f)
}
async function webp(data, w, h, q, size = w) {
  return sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .resize(size)
    .webp({ quality: q, smartSubsample: true })
    .toBuffer()
}
async function scan(name, size = 4096, colour = false) {
  const image = sharp(path.resolve(scanRoot, name + '.jpg')).resize(size, size)
  if (!colour) image.greyscale()
  return image.raw().toBuffer()
}
export async function pavement() {
  const W = 4096,
    H = 4096
  const [aerial, arough, aggregate, relief, rough, norm, road] = await Promise.all([
    scan('aerial_asphalt_01_Diffuse'),
    scan('aerial_asphalt_01_Rough'),
    scan('asphalt_04_Diffuse'),
    scan('asphalt_04_Displacement'),
    scan('asphalt_04_Rough'),
    scan('asphalt_04_nor_gl', 4096, true),
    scan('bitumen_Diffuse', 2048),
  ])
  const base = Buffer.alloc(W * H * 3),
    nrm = Buffer.alloc(base.length),
    orm = Buffer.alloc(base.length),
    glow = Buffer.alloc(base.length)
  // Pixel units are 5.57 mm across, 5.86 mm along. Original detail and its
  // lower-frequency average are sampled separately to retain angular grain.
  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H,
      d = 24 * v
    const dash = Math.abs((d % 12) - 5)
    // Only a soft transverse wash from nearby facades is baked. The 24 m
    // texture must not place a pair of bright pools under every repeat.
    // RaySynapse supplies the separate, alternating lamps at runtime.
    const warmZ = 0.39,
      coldZ = 0.35,
      drenched = 0.39
    const shoulderGroove = smooth((0.145 - Math.abs((d % 0.6) - 0.3)) / 0.037)
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W,
        x = (u - 0.5) * 22.8,
        ax = Math.abs(x),
        adr = i + j * W,
        off = adr * 3
      const warp = value(u, v, 55, 49) - 0.5,
        g = hash(i, j) - 0.5,
        slab = value(u, v, 7, 9) - 0.5
      const chips = value(u, v, 630, 544) - 0.5,
        scars = value(u, v, 152, 218) - 0.5
      const longitudinal = value(u, v, 510, 13) - 0.5
      const n =
        ((i * 5 + 110 * warp + 29 * slab + 4096) & 4095) +
        4096 * ((j * 5 + 91 * slab + 60 * warp + 4096) & 4095)
      const b = ((i * 2 + 170 * warp + 4096) & 4095) + 4096 * ((j * 2 + 117 * slab + 4096) & 4095)
      const stone = (aggregate[n] - 129) * 0.41 + (aggregate[b] - 129) * 0.27 + (relief[n] - 102) * 0.15
      const gravel = (aerial[adr] - 98) * 0.76 + stone
      const pit = (relief[n] - 102) * 0.008 + (arough[adr] - 198) * 0.012
      const laneN = Math.round(x / 3.8),
        lane = x - laneN * 3.8
      const e = warp * 0.013 + 0.012 * g + 0.014 * chips
      const lineDist = Math.abs(Math.abs(lane + e) - 1.9)
      const shoulder = ax > 9.64
      const left = x < -9.32
      // The bitumen scan has long wheel marks across its X direction.
      const t =
        ((j * 2 + laneN * 401 + 2048) & 2047) +
        2048 * (Math.floor((lane / 3.8 + 0.5) * 672 + 962 + 6 * warp + 1.5 * chips) & 2047)
      const rut = road[t] - 55
      const wheel =
        Math.abs(lane + 0.027 * Math.sin(4 * x + (d * tau) / 12) + 0.148 * slab + 0.024 * warp) - 0.784
      const weighted = bell(wheel / 0.282),
        tracks = weighted + 0.41 * bell(wheel / 0.123)
      const wear = smooth(0.62 + 0.28 * slab + longitudinal * 0.78 + 0.29 * warp + chips * 0.25)
      const polished = tracks * wear
      const groove = smooth((0.29 - Math.abs(ax - 10.047)) / 0.053) * shoulderGroove
      // Narrow sealant runs and uneven hot-repair edges. The aerial scan carries
      // the larger interconnected seams that would repeat on a small asphalt tile.
      const split = lane + 1.742 + 0.072 * slab + 0.019 * warp + 0.027 * chips
      const turn = warp * 0.124 + scars * 0.043 + chips * 0.031
      const patched = Math.max(Math.abs(x + 3.48 + turn) - 1.591, Math.abs(d - 17.85 + turn) - 2.67)
      const repair = smooth(-patched / 0.062)
      const split0 = bell(split / 0.022) * (0.44 + 0.52 * slab)
      const seal = split0 + bell(patched / 0.046) * 0.7
      const roughShoulder = bell((ax - 10.89) / 0.067)
      const streak = Math.abs(x + 0.08 + Math.sin(tau * v) * 0.271 + turn * 0.25) - 0.814
      const streaks =
        bell(streak / 0.103) * smooth((d - 2) / 5) * smooth((23 - d) / 8) * (0.15 + 0.22 * longitudinal)
      const damp = smooth(
        0.32 -
          0.29 * pit -
          0.47 * slab +
          0.61 * warp -
          0.62 * scars +
          0.38 * polished +
          0.08 * (rut / 8) +
          0.24 * chips,
      )
      const fresh =
        1 -
        0.52 * seal -
        0.44 * groove -
        0.24 * roughShoulder -
        0.24 * repair -
        0.43 * bell((ax - 11.42) / 0.29) -
        0.14 * polished -
        streaks -
        0.18 * damp
      const edge = Math.abs(ax - 9.5 + e)
      const stripe = shoulder
        ? 0
        : ax > 9.32
          ? smooth((0.116 - edge) / 0.015)
          : smooth((0.084 - lineDist) / 0.017) * smooth((1.55 - dash + g * 0.05 + warp * 0.03) / 0.037)
      const flake = smooth(
        (0.71 +
          gravel * 0.015 +
          scars * 0.17 +
          chips * 0.92 +
          pit * 0.42 +
          warp * 0.28 +
          longitudinal * 0.35) *
          1.42,
      )
      const paint = stripe * (0.19 + 0.81 * flake)
      const amber = warmZ * bell((x + 7.35) / 4.2),
        teal = coldZ * bell((x - 7.28) / 4.62)
      const spread =
        bell((ax - 7.886 + 0.41 * warp + 0.26 * slab + chips * 0.44) / 0.93) + 0.32 * bell((ax - 7.76) / 2.44)
      const shine =
        drenched *
        spread *
        (0.16 + 1.43 * damp) *
        Math.max(0.08, 0.56 + 0.57 * chips + 0.6 * pit + scars * 0.51 + longitudinal * 0.19 + 0.2 * g)
      const hot = x < 0 ? shine : 0,
        ice = shine - hot
      const core = bell((ax - 2.34 + 0.33 * slab + warp * 0.44) / 0.88)
      const neon = core * damp * (0.63 + 0.47 * warp + 0.51 * chips) * (x < 0 ? 0.39 : 0.26)
      const micro = gravel + g * 12 + chips * 9 + slab * 15 + warp * 7 + scars * 8 + longitudinal * 11
      const common = 80 + micro + (shoulder ? -7 : rut * 0.76)
      const dark = fresh * (0.858 + 0.06 * slab)
      const k = paint * (130 + g * 27 + stone * 0.5 + amber * 14 + teal * 17)
      const s = dark * (1 - 0.44 * paint)
      base[off] = byte(
        s * (common + amber * 66 + teal * 4 + hot * 70 + ice * 9 + (x < 0 ? 52 : 7) * neon) + k * 1.13,
      )
      base[off + 1] = byte(
        s * (common + 2 + amber * 40 + teal * 39 + hot * 42 + ice * 58 + (x < 0 ? 7 : 36) * neon) +
          k * (left ? 0.72 : 1.14),
      )
      base[off + 2] = byte(
        s * (common + 8 + amber * 14 + teal * 57 + hot * 18 + ice * 76 + (x < 0 ? 31 : 61) * neon) +
          k * (left ? 0 : 1.12),
      )
      // Wet low spots, dry protruding stones, tyre polishing and fresh sealant
      // give different reflection lobes under each passing light.
      const roughness = (rough[n] - 237) * 1.15 + (arough[adr] - 198) * 0.69 + (relief[n] - 102) * 0.29
      const reliefStrength = (0.89 - 0.52 * damp) * (1 - 0.57 * paint) * (1 - 0.3 * repair)
      const nx =
        ((norm[n * 3] - 128) * 0.85 + (norm[b * 3] - 128) * 0.54 + scars * 9 + warp * 8) * reliefStrength
      const ny =
        ((norm[n * 3 + 1] - 128) * 0.85 + (norm[b * 3 + 1] - 128) * 0.54 + chips * 9 + slab * 7) *
          reliefStrength +
        17 * Math.sin(((d % 0.6) - 0.3) * 14) * groove
      orm[off] = 255
      orm[off + 1] = byte(
        Math.max(
          52,
          152 +
            roughness -
            68 * damp +
            11 * warp +
            9 * slab -
            18 * polished -
            28 * seal +
            16 * repair +
            26 * paint,
        ),
      )
      orm[off + 2] = 0
      nrm[off] = byte(128 + nx)
      nrm[off + 1] = byte(128 + ny)
      nrm[off + 2] = byte(128 + Math.sqrt(Math.max(0, 127 * 127 - sqr(nx) - sqr(ny))))
      const l = byte(
        dark * (27 + micro * 0.8 + 42 * amber + 48 * teal + shine * 42) + paint * (left ? 95 : 157),
      )
      glow[off] = glow[off + 1] = glow[off + 2] = l
    }
  }
  return Promise.all([
    webp(base, W, H, 92),
    webp(nrm, W, H, 94, 3072),
    webp(orm, W, H, 90, 2048),
    webp(glow, W, H, 87, 1536),
  ])
}

// Weathered poured concrete. Packed channels are occlusion, roughness and
// metalness. A continuous metre projection avoids stretching the scan on pylons.
export async function concrete() {
  const side = 1024
  const [diffuse, rough, detail] = await Promise.all([
    scan('concrete_layers_02_Diffuse', side),
    scan('concrete_layers_02_Rough', side),
    scan('concrete_layers_02_nor_gl', side, true),
  ])
  const base = Buffer.alloc(3 * side * side),
    packed = Buffer.alloc(base.length)
  for (let i = 0; i < diffuse.length; i++) {
    const c = 163 + (diffuse[i] - 123) * 1.31
    base[3 * i] = byte(0.973 * c)
    base[3 * i + 1] = byte(0.987 * c)
    base[3 * i + 2] = byte(c)
    packed[3 * i] = 255
    packed[3 * i + 1] = byte(rough[i])
  }
  const [albedo, normal, orm] = await Promise.all([
    webp(base, side, side, 91),
    webp(detail, side, side, 95, 768),
    webp(packed, side, side, 90, 512),
  ])
  return { albedo, normal, packed: orm, scale: 3.55 }
}
