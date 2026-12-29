export const playlist = [
  { file: 'track1.mp3', name: 'RHYNO' },
  { file: 'track2.mp3', name: 'Flower In A Hurricane' },
  { file: 'track3.mp3', name: 'Track 03' },
  { file: 'track4.mp3', name: 'Blood In Your Eyes' },
  { file: 'track5.mp3', name: 'Track 05' },
] as const

// Shuffle once on page load. Car swaps, retries and pause never redraw the order.
export function shuffleStation(previous = -1, random = Math.random) {
  const queue = playlist.map((_, i) => i)
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[queue[i], queue[j]] = [queue[j], queue[i]]
  }
  if (queue[0] === previous) {
    const j = 1 + Math.floor(random() * (queue.length - 1))
    ;[queue[0], queue[j]] = [queue[j], queue[0]]
  }
  return queue
}
