// Audit the embedded textures, independently of the camera QA run.
// Bright islands count distinct connected high-intensity regions in an
// atlas, not visible bulbs: covers, perspective and mips affect visibility.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { io } from './mesh.mjs'
import { signatures } from './signatures.mjs'
const cars = JSON.parse(readFileSync('public/cars/manifest.json'))

async function channel(texture, n) {
  const { data, info } = await sharp(texture.getImage())
    .extractChannel(n)
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { pixels: data, width: info.width, height: info.height }
}

function islands({ pixels, width }, cutoff, min) {
  const mask = pixels.map((x) => Number(x >= cutoff))
  let count = 0,
    longest = 0
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue
    const stack = [start]
    mask[start] = 0
    let area = 0
    while (stack.length) {
      const i = stack.pop()
      area++
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (!mask[j]) continue
        mask[j] = 0
        stack.push(j)
      }
    }
    if (area >= min) count++
    longest = Math.max(area, longest)
  }
  return [count, longest]
}

// The Cheetah maps a single circular texture onto each physical lens,
// instead of packing every diode of the vehicle into an atlas.
function checkSockets(doc, material, expected) {
  const sockets = new Set()
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMaterial() !== material) continue
      const uv = primitive.getAttribute('TEXCOORD_0')
      const positions = primitive.getAttribute('POSITION')
      for (let i = 0; i < uv.getCount(); i++) {
        const [u, v] = uv.getElement(i, [])
        if (Math.hypot(u - 0.5, v - 0.5) < 0.01) {
          sockets.add(Math.round(positions.getElement(i, [])[0] * 1000))
        }
      }
    }
  }
  assert.equal(sockets.size, expected, 'Cheetah ' + material.getName() + ' socket count')
}

for (const car of [...cars.players, ...cars.traffic]) {
  const doc = await io.read('public/cars/' + car.file)
  const material = (key) =>
    doc
      .getRoot()
      .listMaterials()
      .find((m) => m.getName() === key)
  const rear = material('tail'),
    head = material('head')
  const traffic = cars.traffic.includes(car)
  const park = await channel(rear.getEmissiveTexture(), 0)
  const brake = await channel(rear.getMetallicRoughnessTexture(), 2)
  const arc = await channel(head.getEmissiveTexture(), 2)
  const mirror = await channel(head.getMetallicRoughnessTexture(), 2)
  const info = car.id + ' '
  assert.equal(brake.pixels.length, park.pixels.length)
  assert.equal(mirror.pixels.length, arc.pixels.length)
  assert.ok(
    mirror.pixels.some((n) => n > 64),
    info + 'missing reflector',
  )
  if (car.id === 'cheetah') {
    checkSockets(doc, rear, 6)
    checkSockets(doc, head, 4)
    for (const map of [park, brake, arc, mirror]) {
      assert.equal(map.width, 256)
      assert.equal(map.height, 256)
    }
    const centre = 128 * 256 + 128
    assert.ok(arc.pixels[centre] > 200, 'Cheetah xenon centre')
    assert.ok(brake.pixels[centre] > 150 && park.pixels[centre] < 55, 'Cheetah brake centre')
    for (let j = 0; j < 48; j++) {
      const a = (j * Math.PI) / 24
      const k = centre + Math.round(89 * Math.sin(a)) * 256 + Math.round(89 * Math.cos(a))
      assert.ok(park.pixels[k] > 190 && brake.pixels[k] < 50, 'Cheetah running ring')
    }
    console.log(info + '6 running rings with independent brake centres, 4 front sockets')
    continue
  }
  assert.equal(park.width, traffic ? 960 : 1920)
  const p = islands(park, 180, 5),
    b = islands(brake, 150, 5),
    f = islands(arc, 120, 3)
  assert.ok(b[0] > 8 && b[1] < 700, info + 'missing separated brake diodes')
  if (car.id === 'porsche') {
    // The Carrera's running light is a continuous fibre, separate from its brake pixels.
    assert.ok(p[0] === 1 && p[1] > 7000 && p[1] < 11000, info + 'interrupted or oversized running light')
  } else {
    assert.ok(p[0] > 20 && p[1] < 700, info + 'missing separated running diodes')
  }
  assert.ok(f[0] >= signatures[car.id].bulbs.length * 2, info + 'incomplete xenon array')
  if (traffic) {
    const far = await io.read('public/cars/' + car.id + '-far.glb')
    for (const key of ['head', 'tail']) {
      const m = far
        .getRoot()
        .listMaterials()
        .find((m) => m.getName() === key)
      for (const slot of ['getEmissiveTexture', 'getMetallicRoughnessTexture']) {
        assert.deepEqual(m[slot]().getImage(), material(key)[slot]().getImage(), info + key + ' LOD mismatch')
      }
    }
  }
  console.log(
    info +
      'park ' +
      p[0] +
      ', brake ' +
      b[0] +
      ', front ' +
      f[0] +
      ', largest rear island ' +
      Math.max(p[1], b[1]) +
      ' px',
  )
}
