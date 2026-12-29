import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import * as T from 'three'
export const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready])
export async function load(file, filter = () => true, rotation = 0, detail = false) {
  const d = await io.read(file)
  await d.transform(dequantize())
  const output = []
  const scene = d.getRoot().listScenes()[0]
  scene.traverse((n) => {
    const mesh = n.getMesh()
    if (!mesh || !filter(n)) return
    let mat = new T.Matrix4().makeRotationY(rotation).multiply(new T.Matrix4().fromArray(n.getWorldMatrix()))
    for (const p of mesh.listPrimitives()) {
      const m = p.getMaterial()
      const g = new T.BufferGeometry()
      for (const [inAttr, outAttr] of [
        ['POSITION', 'position'],
        ['NORMAL', 'normal'],
      ]) {
        const a = p.getAttribute(inAttr)
        if (a) g.setAttribute(outAttr, new T.BufferAttribute(new Float32Array(a.getArray()), 3))
      }
      const indices =
        p.getIndices()?.getArray() ?? Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i)
      g.setIndex(new T.BufferAttribute(new Uint32Array(indices), 1))
      if (mat.determinant() < 0) {
        const a = g.index.array
        for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]
      }
      g.applyMatrix4(mat)
      if (!g.attributes.normal) g.computeVertexNormals()
      const tex = m?.getBaseColorTexture()
      const uv = p.getAttribute('TEXCOORD_0')
      if (tex && uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv.getArray()), 2))
      const node = n.getName(),
        material = m?.getName() || 'default',
        color = m?.getBaseColorFactor() ?? [1, 1, 1, 1],
        ancestor = n.getParentNode()?.getName() ?? ''
      const key = d.getRoot().listMaterials().indexOf(m)
      if (detail)
        console.log(
          node,
          ancestor,
          key,
          material,
          color.map((c) => c.toFixed(2)).join(' '),
          g.index.count / 3,
          [...extents([g]).min, ...extents([g]).max].map((v) => v.toFixed(3)).join(' '),
        )
      output.push({ node, ancestor, g, material, key, color, texture: tex && uv ? tex.getImage() : null })
    }
  })
  return output
}
export function extents(gg) {
  const b = new T.Box3()
  for (const g of gg) {
    g.computeBoundingBox()
    b.union(g.boundingBox)
  }
  return b
}
export function reduce(g, target) {
  if (g.index.count <= target * 3) return g
  const p = g.attributes.position.array,
    n = g.attributes.normal.array
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    g.index.array,
    p,
    3,
    n,
    3,
    [0.017, 0.017, 0.017],
    null,
    Math.ceil(target) * 3,
    0.018,
    ['Permissive', 'Prune'],
  )
  const [map, count] = MeshoptSimplifier.compactMesh(indices)
  for (const a of ['position', 'normal']) {
    const old = g.attributes[a].array,
      arr = new Float32Array(count * 3)
    for (let i = 0; i < map.length; i++) {
      let j = map[i]
      if (j !== 0xffffffff) {
        arr[3 * j] = old[3 * i]
        arr[3 * j + 1] = old[3 * i + 1]
        arr[3 * j + 2] = old[3 * i + 2]
      }
    }
    g.setAttribute(a, new T.BufferAttribute(arr, 3))
  }
  g.setIndex(new T.BufferAttribute(indices, 1))
  return g
}
if (import.meta.url === 'file://' + process.argv[1]) {
  for (const file of process.argv.slice(2)) {
    const meshes = await load(file, () => true, 0, true)
    console.log(
      file,
      extents(meshes.map((m) => m.g)),
      meshes.reduce((a, m) => a + m.g.index.count / 3, 0),
    )
  }
}
