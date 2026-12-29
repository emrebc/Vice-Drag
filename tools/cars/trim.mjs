import * as T from 'three'
import sharp from 'sharp'

// Model lettering and brightwork use one local cutout texture per car.
// Each row is fitted to the triangulated trunk after simplification.
const silver = 'url(#chrome)'
const word = (text, size = 78, spacing = 0) =>
  `<text x="128" y="${64 + size * 0.36}" font-weight="bold" font-style="italic" letter-spacing="${spacing}" font-size="${size}" fill="${silver}" stroke="#161724" stroke-width="3" paint-order="stroke">${text}</text>`
const gt = `<g font-weight="900" font-style="italic"><text x="128" y="47" font-size="55" fill="${silver}" stroke="#1e2531" stroke-width="2">GT</text><text x="128" y="117" font-size="98" fill="#ef142a" stroke="white" stroke-width="3">R</text></g>`
const m = (model) =>
  `<g transform="translate(27 32) skewX(-20)"><path d="M0 0H17V64H0Z" fill="#39a4ea"/><path d="M19 0H36V64H19Z" fill="#234ab0"/><path d="M38 0H55V64H38Z" fill="#ed1e33"/></g><g transform="translate(31 0)">${word(model, model.length > 3 ? 41 : 73)}</g>`
const roundel = `<circle cx="128" cy="64" r="59" fill="#141927" stroke="${silver}" stroke-width="6"/><circle cx="128" cy="64" r="36" fill="white"/><path d="M128 64H92A36 36 0 0 1 128 28ZM128 64H164A36 36 0 0 1 128 100Z" fill="#167fd5"/><text x="128" y="24" fill="white" font-size="15" font-weight="bold">B M W</text>`
const toyota = `<g fill="none" stroke="${silver}" stroke-width="9"><ellipse cx="128" cy="64" rx="84" ry="54"/><ellipse cx="128" cy="64" rx="23" ry="54"/><ellipse cx="128" cy="36" rx="61" ry="23"/></g>`
const nissan = `<circle cx="128" cy="64" r="49" stroke="${silver}" stroke-width="14" fill="none"/><rect x="60" y="48" width="136" height="32" rx="6" fill="${silver}"/><text x="128" y="72" font-size="23" fill="#303239" font-weight="bold">NISSAN</text>`
const marking = {
  r34: [
    [0.269, 0.829, 0.181, 0.102, gt],
    [0, 0.743, 0.407, 0.069, word('SKYLINE', 44, 4)],
  ],
  r35: [
    [0.327, 0.882, 0.212, 0.108, gt],
    [-0.27, 0.857, 0.216, 0.071, word('nismo', 80)],
  ],
  supra: [
    [0, 0.859, 0.164, 0.076, toyota],
    [0.581, 0.61, 0.224, 0.068, word('Supra', 76)],
  ],
  m3gtr: [
    [0, 0.927, 0.174, 0.085, roundel],
    [0.405, 0.892, 0.22, 0.076, m('M3 GTR')],
  ],
  '350z': [
    [0, 0.853, 0.17, 0.084, nissan],
    [0.347, 0.721, 0.179, 0.061, word('350Z', 84)],
  ],
}
export async function decals(id, doc, mesh, attr, body) {
  const rows = marking[id]
  if (!rows) return 0
  const surface = new T.Mesh(body, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 2)
  const vertices = [],
    indices = [],
    normals = [],
    uv = []
  let artwork = ''
  for (const [i, [x, y, w, h, symbol]] of rows.entries()) {
    const first = vertices.length / 3
    ray.ray.origin.set(x, y, 3)
    const origin = ray.intersectObject(surface, false)[0]
    if (!origin) throw Error('No rear panel for ' + id + ' at ' + [x, y])
    const N = origin.face.normal.clone().normalize()
    const Z = origin.point.z
    const cols = 9,
      bands = 4
    artwork += '<g transform="translate(0 ' + i * 128 + ')">' + symbol + '</g>'
    for (let r = 0; r <= bands; r++)
      for (let c = 0; c <= cols; c++) {
        const u = c / cols,
          v = r / bands
        ray.ray.origin.set(x + w * (u - 0.5), y + h * (0.5 - v), 3)
        const point = ray.intersectObject(surface, false)[0]
        const loc = ray.ray.origin
        const planeZ = Z - ((loc.x - x) * N.x + (loc.y - y) * N.y) / N.z
        const depth = point && Math.abs(point.point.z - planeZ) < 0.016 ? point.point.z : planeZ
        vertices.push(loc.x, loc.y, depth + 0.005)
        normals.push(...N.toArray())
        uv.push(u, (v + i) / rows.length)
        if (r < bands && c < cols) {
          const j = first + r * (cols + 1) + c
          indices.push(j, j + cols + 1, j + 1, j + 1, j + cols + 1, j + cols + 2)
        }
      }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256" text-anchor="middle" font-family="Arial"><defs><linearGradient id="chrome" x2=".15" y2="1"><stop stop-color="#7c9dba"/><stop offset=".36" stop-color="#ffffff"/><stop offset=".51" stop-color="#b1cddf"/><stop offset=".57" stop-color="#536b88"/><stop offset=".77" stop-color="#e9eaf6"/></linearGradient></defs>${artwork}</svg>`
  const tex = doc
    .createTexture('insignia')
    .setMimeType('image/png')
    .setImage(await sharp(Buffer.from(svg)).png().toBuffer())
  const material = doc
    .createMaterial('insignia')
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.41)
    .setMetallicFactor(0.61)
    .setRoughnessFactor(0.24)
    .setBaseColorTexture(tex)
    .setEmissiveTexture(tex)
    .setEmissiveFactor([0.175, 0.18, 0.209])
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(material)
      .setAttribute('POSITION', attr('VEC3', new Float32Array(vertices)))
      .setAttribute('NORMAL', attr('VEC3', new Float32Array(normals)))
      .setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(uv)))
      .setIndices(attr('SCALAR', new Uint16Array(indices))),
  )
  return indices.length / 3
}

const sourceMaterials = {
  bmw: { logo: 'factoryLogo', material: 'factoryMetal' },
  aventador: { Grille: 'ventMesh', LP_700: 'modelNumber', Logo: 'factoryLogo', Moteur: 'engineCover' },
  porsche: { Porsche_911_C4S_2020_Aerokit: 'factoryLogo' },
  scirocco: { vw_logo010_0_68: 'factoryLogo', vw_logo01_0_47: 'factoryLogo' },
}
export function retainMap(id, part) {
  return part.texture && sourceMaterials[id]?.[part.material]
}
export async function restoreMap(doc, attr, key, image, g, material, primitive) {
  const buf = await sharp(image).png().toBuffer()
  const tex = doc.createTexture(key).setMimeType('image/png').setImage(buf)
  material.setBaseColorTexture(tex)
  if (key === 'ventMesh') material.setAlphaMode('MASK').setAlphaCutoff(0.36)
  if (key === 'factoryLogo' || key === 'modelNumber')
    material.setEmissiveTexture(tex).setEmissiveFactor([0.12, 0.12, 0.12])
  primitive.setAttribute('TEXCOORD_0', attr('VEC2', g.attributes.uv.array))
}
