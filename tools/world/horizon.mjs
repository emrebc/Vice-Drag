// Distant coastal districts. At 260 m and 810p one pixel spans about
// 30 cm. Keep signs, illuminated elements and windows intact.
// Small metalwork below this screen footprint is only drawn up close.
import { NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRMaterialsUnlit, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions'
import { compactPrimitive } from '@gltf-transform/functions'
const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsUnlit, KHRMaterialsEmissiveStrength])
export async function horizon(id) {
  const doc = await io.read('public/world/' + id + '.glb')
  let before = 0,
    after = 0
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) {
      const name = p.getMaterial().getName().slice(6)
      const attr = p.getAttribute('POSITION').getArray()
      const indices = p.getIndices(),
        a = indices.getArray(),
        out = []
      // Thin bright tubes and the alpha-cut foliage need continuity in motion.
      const filter = name === 'strip' || name === 'surface'
      for (let i = 0; i < a.length; i += 3) {
        const j = a[i] * 3,
          k = a[i + 1] * 3,
          l = a[i + 2] * 3
        if (filter) {
          const x = attr[k] - attr[j],
            y = attr[k + 1] - attr[j + 1],
            z = attr[k + 2] - attr[j + 2]
          const u = attr[l] - attr[j],
            v = attr[l + 1] - attr[j + 1],
            w = attr[l + 2] - attr[j + 2]
          const twiceArea = Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u)
          if (
            twiceArea < 0.19 &&
            Math.max(Math.abs(x), Math.abs(y), Math.abs(z), Math.abs(u), Math.abs(v), Math.abs(w)) < 1.72
          )
            continue
        }
        out.push(a[i], a[i + 1], a[i + 2])
      }
      before += a.length / 3
      after += out.length / 3
      if (out.length && out.length < a.length) {
        indices.setArray(new a.constructor(out))
        compactPrimitive(p)
      }
    }
  await io.write('public/world/' + id + '-far.glb', doc)
  console.log('horizon', id, before, after)
}
