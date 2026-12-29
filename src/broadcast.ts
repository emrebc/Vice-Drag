import type { Sound } from './audio.ts'

// The first card belongs to the handoff, not the menu or the countdown.
// A game-clock lifetime keeps the title readable through a pause.
export class Broadcast {
  private title = ''
  private remaining = 0
  private card = document.querySelector<HTMLElement>('#onAir')!
  private line = this.card.querySelector<HTMLElement>('strong')!
  reset() {
    this.title = ''
    this.remaining = 0
    this.card.classList.remove('live')
  }
  update(sound: Sound, dt: number) {
    const station = sound.radio
    if (sound.muted || !station.volume || !station.onAir) {
      this.reset()
      return
    }
    if (station.name && this.title !== station.name) {
      this.title = station.name
      this.line.textContent = this.title.toLocaleUpperCase('en-US')
      this.remaining = 4.6
      this.card.classList.add('live')
      this.line.getAnimations().forEach((a) => a.cancel())
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
        this.line.animate(
          [
            { opacity: 0.82, transform: 'translateY(4px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 290 },
        )
    }
    if (this.remaining > 0 && (this.remaining -= dt) <= 0) this.card.classList.remove('live')
  }
}
