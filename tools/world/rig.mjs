// Rigid joint palette in the local plane of the pier wheel. Each body has a
// single weight. No interpolation can bend a strut or skew a gondola window.
export function applyRig(doc, mesh, scene, buf) {
  const root = doc.createNode('Bearing')
  scene.addChild(root)
  const skin = doc.createSkin('Marina drive').setSkeleton(root).addJoint(root)
  scene.listChildren()[0].setSkin(skin)
  const names = [
    'Cycle',
    'Rim',
    ...Array.from({ length: 36 }, (_, i) => 'Carriage' + i),
    ...Array.from({ length: 4 }, (_, i) => 'Sail' + i),
  ]
  const matrix = new Float32Array((names.length + 1) * 16)
  for (let i = 0; i <= names.length; i++) {
    matrix.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], i * 16)
    if (i) {
      const j = doc.createNode(names[i - 1])
      root.addChild(j)
      skin.addJoint(j)
    }
  }
  const attr = (kind, data) => doc.createAccessor().setBuffer(buf).setType(kind).setArray(data)
  skin.setInverseBindMatrices(attr('MAT4', matrix))
  const motion = doc.createAnimation('Marina')
  const times = attr('SCALAR', new Float32Array([0, 0.25, 0.5, 0.75, 1]))
  const keys = []
  for (let k = 0; k < 5; k++) keys.push(0, 0, Math.sin((k * Math.PI) / 4), Math.cos((k * Math.PI) / 4))
  const sampler = doc
    .createAnimationSampler()
    .setInput(times)
    .setOutput(attr('VEC4', new Float32Array(keys)))
  motion
    .addSampler(sampler)
    .addChannel(
      doc.createAnimationChannel().setTargetNode(skin.listJoints()[1]).setSampler(sampler).setTargetPath('rotation'),
    )
}
