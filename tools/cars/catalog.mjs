// Metres, +Y up, -Z forward. Width is body width without mirrors, for traffic.
export const catalog = [
  ['r34', 'Nissan Skyline GT-R R34', '#2367f0', 1.785, 'f040d64e', 4.6, 0.613, 'VCE 034'],
  ['r35', 'Nissan GT-R Nismo R35', '#f4f2f0', 1.895, '3b9783a5', 4.69, 0.65, 'VCE 035'],
  ['supra', 'Toyota Supra A80', '#ffbd13', 1.81, '7bb418cf', 4.52, 0.56, 'VCE 095'],
  ['m3gtr', 'BMW M3 GTR E46', '#bcc4d2', 1.82, 'f1b00ff3', 4.49, 0.725, 'GTR 046'],
  ['350z', 'Nissan 350Z', '#ea5925', 1.85, 'cb58159c', 4.4, 0.56, 'ZED 350'],
  ['mercedes', 'Mercedes-AMG C 63 Coupé', '#a2abbd', 1.899, 'c63', 0, 0.493, 'AMG 063'],
  ['bmw', 'BMW M3 Sedan F80', '#2876df', 1.877, 'f80', 0, 0.785, 'F80 003'],
  ['scirocco', 'Volkswagen Scirocco III', '#84cc25', 1.81, 'scirocco', 0, 0.54, 'VCE 013'],
  ['ferrari', 'Ferrari LaFerrari', '#fa231d', 1.99, 'ferrari', 0, 0.475, 'F15 0V'],
  ['aventador', 'Lamborghini Aventador LP 700-4', '#ff791b', 2.03, 'aventador', 0, 0.63, 'LP 700'],
  ['porsche', 'Porsche 911 Carrera 4S', '#2ed4db', 1.852, 'porsche', 0, 0.594, 'MIA 911'],
  ['juniper', 'Tesla Model Y Juniper', '#eef2ff', 1.946, 'juniper', 0, 0.537, 'MIA 025'],
  ['hellcat', 'Dodge Challenger SRT Hellcat', '#e62f14', 1.932, '94208b77', 5.02, 0.581, 'SRT 707'],
  ['sultan', 'Karin Sultan', '#16bdad', 1.84, 'ee88ad94', 4.5468, 0.498, 'VCE 808'],
  ['cheetah', 'Grotti Cheetah ’95', '#f7f3eb', 1.984, 'cheetah2mid', 4.535, 0.382, 'VCE 095'],
  ['civic', 'Honda Civic', '#dadfe4', 1.81, 'Civic', 0, 0.754, 'GVT 209'],
  ['tucson', 'Hyundai Tucson', '#bb203e', 1.86, 'Tucson', 0, 0.749, 'OCE 321'],
  ['octavia', 'Škoda Octavia RS', '#436ab1', 1.814, 'Octavia', 0, 0.818, 'WAV 108'],
  ['astra', 'Opel Astra GTC', '#687180', 1.97, 'Astra', 0, 0.507, 'SUN 472'],
  ['sprinter', 'Mercedes-Benz Sprinter', '#dadae0', 1.986, 'ae025c38', 6.65, 0.649, 'BAY 313'],
  ['scania', 'Scania Truck', '#2f65a5', 2.535, '36c1afef', 6.05, 0.952, 'DCK 620'],
  ['taxi', 'Ford Crown Victoria Taxi', '#ffbe12', 1.986, '2429a825', 5.38, 0.784, 'CAB 233'],
  ['ranger', 'Ford Ranger Raptor', '#1971bd', 2.047, 'fffd6f07', 5.45, 0.52, 'FLA 505'],
  ['golf', 'Volkswagen Golf VII', '#c9b30e', 1.799, '0fcad851', 4.26, 0.485, 'GUL 717'],
  ['q7', 'Audi Q7', '#dbe4e7', 1.968, '65917c52', 5.05, 0.868, 'QTR 725'],
  ['cx5', 'Mazda CX-5', '#c62535', 1.854, '0ca0354c', 4.56, 0.737, 'MIA 652'],
]
export const materials = {
  marker: ['#e88527', 0.25, 0.25, [1, 0.32, 0.012]],
  paint: ['#ffffff', 0.31, 0.23],
  rubber: ['#18191d', 0.04, 0.71],
  trim: ['#141521', 0.22, 0.34],
  glass: ['#283a54', 0.38, 0.1],
  alloy: ['#9aa1ad', 0.69, 0.29],
  metal: ['#e8edf8', 0.93, 0.137],
  rotor: ['#59575c', 0.56, 0.45],
  dark: ['#292938', 0.35, 0.43],
  carbon: ['#3b3f4e', 0.36, 0.28],
  calipers: ['#de2921', 0.25, 0.33],
  orange: ['#fd6e0f', 0.22, 0.27],
  badge: ['#ffc210', 0.33, 0.19],
  seat: ['#651e2a', 0.12, 0.59],
  tail: ['#ae0212', 0.16, 0.2, [1, 0.003, 0.013]],
  lens: ['#a30110', 0.17, 0.17, [0.51, 0.001, 0.009]],
  led: ['#e7f3fc', 0.16, 0.17, [0.53, 0.78, 1]],
  head: ['#8d9bb5', 0.43, 0.15, [0.15, 0.22, 0.31]],
  backup: ['#ccd7da', 0.44, 0.18],
  red: ['#9f0c12', 0.31, 0.26, [0.085, 0.001, 0.003]],
  grey: ['#575765', 0.4, 0.25],
  plate: ['#ffffff', 0.03, 0.5],
  cream: ['#dedfdb', 0.05, 0.32],
}
const materialMaps = {
  r34: 'calipers trim metal alloy alloy rotor rotor rubber grey red cream skip trim paint carbon metal metal metal glass head tail orange orange orange red backup led led head dark dark trim trim metal trim alloy metal dark orange led metal',
  r35: 'paint trim trim glass carbon trim grey trim trim trim tail red metal metal led alloy calipers rubber',
  supra:
    'paint carbon grey metal tail metal glass lens led alloy dark grey trim trim trim alloy grey cream dark rubber alloy calipers dark rotor rotor head',
  m3gtr:
    'alloy grey trim trim paint metal head alloy trim backup trim alloy metal metal metal metal metal calipers alloy rotor grey rubber glass rubber glass trim grey led head backup seat trim trim trim tail lens red carbon rubber',
  '350z':
    'paint trim metal trim alloy rubber tail alloy carbon red head metal grey glass trim metal calipers grey alloy calipers alloy grey alloy alloy rubber',
}
export function surface(id, part) {
  if (materialMaps[id]) {
    if (id === 'm3gtr' && part.key === 24 && part.ancestor.startsWith('headlight')) return 'head'
    if (id === 'r34' && part.key === 21) return 'tail'
    if (id === 'r34' && part.key === 30) return 'metal'
    if (id === 'r34' && part.key === 31) return 'red'
    if (id === 'r35' && part.key === 3 && part.ancestor.startsWith('Lights')) return 'head'
    if (id === 'r35' && part.key === 3 && part.ancestor.startsWith('Retro')) return 'metal'
    if (id === 'm3gtr' && part.ancestor.startsWith('roof_')) return 'carbon'
    return materialMaps[id].split(' ')[part.key]
  }
  const key = part.material.replace(/^(amg|bmw)_/, '').split('.')[0]
  return (
    {
      bodyPaint: 'paint',
      windows: 'glass',
      tyre: 'rubber',
      rim: 'alloy',
      brake: 'tail',
      tailTexture: 'red',
      tailLens: 'lens',
      blackTrim: 'trim',
      plasticTrim: 'dark',
      lightBar: 'tail',
      daylight: 'led',
      plate: 'trim',
      frontPlate: 'trim',
      clearLens: 'head',
      lampGlass: 'head',
      satin: 'alloy',
      projector: 'led',
      reverse: 'backup',
      a_85a5c9fa011_0_46: 'skip',
    }[key] || (materials[key] ? key : 'trim')
  )
}
