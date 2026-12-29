export const bodyPaints = [
  ['Fabrika', ''],
  ['Kar beyazı', '#fcfcff'],
  ['Gümüş', '#afb8c7'],
  ['Titanyum', '#656d80'],
  ['Yarış kırmızısı', '#ed152c'],
  ['Mercan', '#fc5625'],
  ['Güneş sarısı', '#ffca12'],
  ['Limon yeşili', '#99e313'],
  ['Zümrüt', '#048356'],
  ['Turkuaz', '#00d6c5'],
  ['Buz mavisi', '#43adff'],
  ['Kobalt', '#1942e9'],
  ['Mor', '#863ae8'],
  ['Fuşya', '#ff2085'],
  ['Bordo', '#8d1236'],
  ['Gece siyahı', '#161823'],
] as const
export const neons = [
  ['Kapalı', ''],
  ['Camgöbeği', '#00eeff'],
  ['Mavi', '#2348ff'],
  ['Mor', '#aa19ff'],
  ['Pembe', '#ff0980'],
  ['Kırmızı', '#ff1210'],
  ['Kehribar', '#ff9000'],
  ['Yeşil', '#4bff39'],
] as const
export type Finish = { paint: number; neon: number }
export function finishFor(value?: Partial<Finish>): Finish {
  const safe = (n: unknown, length: number) =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < length ? n : 0
  return { paint: safe(value?.paint, bodyPaints.length), neon: safe(value?.neon, neons.length) }
}
// RaySynapse material factors and light colours are linear. CSS samples are sRGB.
export function linearRgb(hex: string): [number, number, number] {
  const channel = (i: number) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return [channel(1), channel(3), channel(5)]
}
