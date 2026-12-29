// The Scania cab atlas is a mixture of body colour and fixtures. On UV
// boundaries, classifying by a single texel misclassifies whole triangles.
// Recover continuous bodywork by following welded edges across the UV splits.
export function cabPanels(doc) {
  const edgeMap = new Map(),
    pieces = [],
    verts = new Map()
  for (const name of ['cabTrim', 'paint']) {
    const p = doc
      .getRoot()
      .listMeshes()[0]
      .listPrimitives()
      .find((p) => p.getMaterial().getName() === name)
    const v = p.getAttribute('POSITION').getArray(),
      ix = p.getIndices().getArray()
    const vs = Array.from({ length: v.length / 3 }, (_, i) => {
      const key = Array.from(v.subarray(3 * i, 3 * i + 3))
        .map((x) => Math.round(x * 10000))
        .join(',')
      if (!verts.has(key)) verts.set(key, verts.size)
      return verts.get(key)
    })
    for (let i = 0; i < ix.length; i += 3) {
      const xyz = [0, 1, 2].map((j) => (v[3 * ix[i] + j] + v[3 * ix[i + 1] + j] + v[3 * ix[i + 2] + j]) / 3)
      const item = { i, xyz, name, adj: [], sid: -1 }
      pieces.push(item)
      for (let j = 0; j < 3; j++) {
        const a = vs[ix[i + j]],
          b = vs[ix[i + ((j + 1) % 3)]]
        const k = Math.min(a, b) * 1000000 + Math.max(a, b)
        if (edgeMap.has(k)) {
          const other = edgeMap.get(k)
          item.adj.push(other)
          other.adj.push(item)
        } else edgeMap.set(k, item)
      }
    }
  }
  const sets = []
  for (let f of pieces) {
    if (f.sid !== -1) continue
    const faces = [],
      q = [f]
    const id = sets.length
    while (q.length) {
      const u = q.pop()
      if (u.sid !== -1) continue
      u.sid = id
      faces.push(u)
      for (const it of u.adj) if (it.sid === -1) q.push(it)
    }
    const painted = faces.filter((p) => p.name === 'paint').length
    sets.push(painted > faces.length * 0.5)
  }
  const [src, dst] = ['cabTrim', 'paint'].map((key) =>
    doc
      .getRoot()
      .listMeshes()[0]
      .listPrimitives()
      .find((p) => p.getMaterial().getName() === key),
  )
  const moved = pieces.filter((p) => {
    if (p.name !== 'cabTrim') return false
    const [x, y, z] = p.xyz
    const innerDoor = Math.abs(x) < 1.087 && y > 1.94 && y < 2.82 && z < -1.6 && z > -2.64
    const lip = Math.abs(x) > 0.796 && Math.abs(x) < 1.16 && z < -2.68 && y > 0.824 && y < 0.899
    return !innerDoor && (sets[p.sid] || lip)
  })
  const order = new Map()
  const indices = src.getIndices().getArray(),
    paint = dst.getIndices().getArray()
  const start = dst.getAttribute('POSITION').getCount()
  const ix = new Uint32Array(paint.length + 3 * moved.length)
  ix.set(paint)
  const remove = new Set()
  for (const [n, item] of moved.entries()) {
    remove.add(item.i)
    for (let j = 0; j < 3; j++) {
      const old = indices[item.i + j]
      if (!order.has(old)) order.set(old, start + order.size)
      ix[paint.length + n * 3 + j] = order.get(old)
    }
  }
  src.getIndices().setArray(indices.filter((_, j) => !remove.has(j - (j % 3))))
  dst.getIndices().setArray(ix)
  const pos = src.getAttribute('POSITION').getArray()
  for (const k of dst.listSemantics()) {
    const input = src.getAttribute(k).getArray(),
      a = dst.getAttribute(k)
    const old = a.getArray(),
      size = a.getElementSize()
    const out = new old.constructor(old.length + size * order.size)
    out.set(old)
    for (const [v, d] of order) {
      if (k === 'TEXCOORD_0') {
        out[d * 2] = (pos[v * 3] + 0.58 * pos[v * 3 + 2]) / 0.25
        out[d * 2 + 1] = (pos[v * 3 + 1] - 0.64 * pos[v * 3 + 2] + 0.11 * pos[v * 3]) / 0.25
      } else out.set(input.subarray(v * size, (v + 1) * size), d * size)
    }
    a.setArray(out)
  }
  // Re-index the remaining trim, removing vertices only used by paint.
  const left = src.getIndices().getArray()
  const keep = new Map([...new Set(left)].map((v, i) => [v, i]))
  for (const attr of src.listAttributes()) {
    const old = attr.getArray(),
      size = attr.getElementSize()
    const data = new old.constructor(keep.size * size)
    for (const [v, i] of keep) data.set(old.subarray(v * size, (v + 1) * size), i * size)
    attr.setArray(data)
  }
  src.getIndices().setArray(left.map((v) => keep.get(v)))
  return moved.length
}
