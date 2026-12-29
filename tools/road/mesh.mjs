// Preserve indexed geometry, batch by surface and share texture memory across sections.
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsEmissiveStrength, KHRMaterialsUnlit } from '@gltf-transform/extensions'
import { BoxGeometry, Color, CylinderGeometry, Quaternion, Vector3, Euler } from 'three'
import { stat } from 'node:fs/promises'

const io = new NodeIO().registerExtensions([KHRMaterialsEmissiveStrength, EXTTextureWebP, KHRMaterialsUnlit])
const colors = new Map()
const linear = (rgb) => {
  let c = colors.get(rgb)
  if (!c) {
    c = new Color(rgb).toArray()
    colors.set(rgb, c)
  }
  return c
}
export class Model {
  doc = new Document()
  page = this.doc.createBuffer()
  scene = this.doc.createScene()
  glow = this.doc.createExtension(KHRMaterialsEmissiveStrength)
  mesh = this.doc.createMesh()
  batches = new Map()
  constructor(name) {
    this.name = name
    this.mesh.setName(name)
    this.scene.addChild(this.doc.createNode(name).setMesh(this.mesh))
    this.doc.getRoot().getAsset().copyright =
      'Vice Drag • Road engineering and signage. Asphalt 04 © Jenelle van Heerden and Sergej Majboroda, Aerial Asphalt 01 Bitumen and Concrete Layers 02 © Rob Tuytel, Poly Haven CC0.'
    this.define('Steel', { rough: 0.44, metal: 0.53 })
    this.define('Paint', { rough: 0.58, metal: 0.12 })
    this.define('Rubber', { rough: 0.87 })
  }
  define(
    name,
    {
      base = 0xffffff,
      rough = 0.5,
      metal = 0,
      emission = 0,
      strength = 1,
      albedo,
      normal,
      packed,
      mask,
      unlit = false,
      scale,
    } = {},
  ) {
    const m = this.doc
      .createMaterial(name)
      .setMetallicFactor(metal)
      .setRoughnessFactor(rough)
      .setBaseColorFactor([...linear(base), 1])
      .setEmissiveFactor(linear(emission))
    if (unlit)
      m.setExtension(KHRMaterialsUnlit.EXTENSION_NAME, this.doc.createExtension(KHRMaterialsUnlit).createUnlit())
    if (strength !== 1)
      m.setExtension(
        KHRMaterialsEmissiveStrength.EXTENSION_NAME,
        this.glow.createEmissiveStrength().setEmissiveStrength(strength),
      )
    const texture = (label, bytes) =>
      this.doc
        .createTexture(name + ' ' + label)
        .setImage(bytes)
        .setMimeType(bytes[0] === 137 ? 'image/png' : 'image/webp')
    if (albedo || normal || packed || mask) this.doc.createExtension(EXTTextureWebP).setRequired(true)
    if (albedo) m.setBaseColorTexture(texture('base', albedo))
    if (normal) m.setNormalTexture(texture('normal', normal))
    if (packed) m.setMetallicRoughnessTexture(texture('surface', packed))
    if (mask) m.setEmissiveTexture(mask === albedo ? m.getBaseColorTexture() : texture('glow', mask))
    this.batches.set(name, {
      m,
      vertices: [],
      normals: [],
      uv: [],
      colors: [],
      indices: [],
      textured: !!(albedo || normal || packed || mask),
      tangents: !!normal,
      scale,
    })
  }
  // Accept a regular three.js geometry, or explicitly author a one-sided quad.
  part(name, g, color = 0xffffff) {
    const b = this.batches.get(name)
    const k = b.vertices.length / 3
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv
    const c = linear(color).map((v) => Math.round(255 * v))
    for (let i = 0; i < p.count; i++) {
      b.vertices.push(p.getX(i), p.getY(i), p.getZ(i))
      b.normals.push(n.getX(i), n.getY(i), n.getZ(i))
      if (b.textured) b.uv.push(uv.getX(i), uv.getY(i))
      b.colors.push(...c, 255)
    }
    for (const i of g.index.array) b.indices.push(k + i)
  }
  quad(name, a, b, c, d, color = 0xffffff, uv = [0, 1, 1, 1, 1, 0, 0, 0]) {
    const m = this.batches.get(name)
    const k = m.vertices.length / 3
    const n = new Vector3()
      .subVectors(new Vector3(...b), new Vector3(...a))
      .cross(new Vector3().subVectors(new Vector3(...d), new Vector3(...a)))
      .normalize()
      .toArray()
    m.vertices.push(...a, ...b, ...c, ...d)
    const col = linear(color).map((v) => Math.round(v * 255))
    for (let i = 0; i < 4; i++) {
      m.normals.push(...n)
      m.colors.push(...col, 255)
    }
    if (m.textured) m.uv.push(...uv)
    m.indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  box(name, color, x, y, z, w, h, l, rx = 0, ry = 0, rz = 0) {
    const g = new BoxGeometry(w, h, l)
    if (rx || ry || rz) g.applyQuaternion(new Quaternion().setFromEuler(new Euler(rx, ry, rz)))
    this.part(name, g.translate(x, y, z), color)
  }
  bar(name, color, a, b, r, sides = 10, tip = r, cap = false) {
    const axis = new Vector3(...b).sub(new Vector3(...a))
    const g = new CylinderGeometry(tip, r, axis.length(), sides, 1, !cap)
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize())
    this.part(
      name,
      g.applyQuaternion(q).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
      color,
    )
  }
  async export(file) {
    let count = 0,
      tris = 0,
      verts = 0
    for (const [name, b] of this.batches) {
      const n = b.vertices.length / 3
      if (!n) continue
      if (b.indices.some((i) => i < 0 || i >= n) || b.vertices.some((v) => !Number.isFinite(v)))
        throw Error('bad mesh ' + name)
      count++
      tris += b.indices.length / 3
      verts += n
      const attr = (type, array) => this.doc.createAccessor().setBuffer(this.page).setType(type).setArray(array)
      const p = this.doc
        .createPrimitive()
        .setMaterial(b.m)
        .setAttribute('POSITION', attr('VEC3', Float32Array.from(b.vertices)))
        .setAttribute('NORMAL', attr('VEC3', Float32Array.from(b.normals)))
        .setIndices(attr('SCALAR', (n < 65535 ? Uint16Array : Uint32Array).from(b.indices)))
      if (b.colors.some((v) => v !== 255))
        p.setAttribute('COLOR_0', attr('VEC4', Uint8Array.from(b.colors)).setNormalized(true))

      if (b.tangents) {
        const tangents = []
        for (let i = 0; i < n; i++) {
          if (!b.scale) {
            tangents.push(1, 0, 0, -1)
            continue
          }
          // Project cast concrete in metres. Keep form boards horizontal even
          // across the differently sized anchor blocks and chamfered towers.
          const x = b.vertices[i * 3],
            y = b.vertices[i * 3 + 1],
            z = b.vertices[i * 3 + 2]
          const nx = b.normals[i * 3],
            ny = b.normals[i * 3 + 1],
            nz = b.normals[i * 3 + 2]
          if (Math.abs(ny) > 0.75) {
            b.uv[i * 2] = x / b.scale
            b.uv[i * 2 + 1] = (Math.sign(ny) * z) / b.scale
            tangents.push(1, 0, 0, -1)
          } else {
            b.uv[i * 2] = (Math.abs(nx) > Math.abs(nz) ? -Math.sign(nx) * z : Math.sign(nz) * x) / b.scale
            b.uv[i * 2 + 1] = -y / b.scale
            const magnitude = Math.hypot(nx, nz)
            tangents.push(nz / magnitude, 0, -nx / magnitude, -1)
          }
        }
        p.setAttribute('TANGENT', attr('VEC4', Float32Array.from(tangents)))
      }
      if (b.textured) p.setAttribute('TEXCOORD_0', attr('VEC2', Float32Array.from(b.uv)))
      this.mesh.addPrimitive(p)
    }
    await io.write(file, this.doc)
    const size = (await stat(file)).size
    console.log(file, { primitives: count, tris, vertices: verts, bytes: size })
    return { file, primitives: count, tris, vertices: verts, bytes: size }
  }
}
