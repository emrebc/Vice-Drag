import { clamp } from './race.ts'
import { runtime } from './runtime'
export class InputState {
  private release = () => {}
  fingers = new Map<number, string>()

  clear() {
    this.release()
    this.fingers.clear()
    document.querySelectorAll('.pressed').forEach((e) => e.classList.remove('pressed'))
  }
  constructor() {
    for (const b of document.querySelectorAll<HTMLElement>('[data-drive]')) {
      b.onpointerdown = (e) => {
        e.preventDefault()
        b.setPointerCapture(e.pointerId)
        this.fingers.set(e.pointerId, b.dataset.drive!)
        b.classList.add('pressed')
      }
      b.onlostpointercapture = (e) => {
        this.fingers.delete(e.pointerId)
        b.classList.remove('pressed')
      }
      b.oncontextmenu = (e) => e.preventDefault()
    }
  }
  sample = () => ({ turn: 0, gas: 0, brake: 0, boost: false })
  async init(canvas: HTMLCanvasElement) {
    const { createDevices, pair } = await runtime('input')
    const devices = await createDevices({ canvas })
    const drive = devices.actions({
      steer: {
        type: 'axis',
        bindings: [
          pair('KeyA', 'KeyD'),
          pair('ArrowLeft', 'ArrowRight'),
          pair('Pad.leftStickLeft', 'Pad.leftStickRight'),
        ],
      },
      gas: { type: 'axis', bindings: ['KeyW', 'ArrowUp', 'Pad.rightTrigger'] },
      brake: { type: 'axis', bindings: ['KeyS', 'ArrowDown', 'Space', 'Pad.leftTrigger'] },
      boost: { bindings: ['ShiftLeft', 'ShiftRight', 'Pad.south'] },
    })
    this.release = () => {
      devices.focusLost()
      devices.poll()
      drive.update()
    }
    this.sample = () => {
      devices.poll()
      drive.update()
      const keys = Array.from(this.fingers.values()),
        touch = (name: string) => Number(keys.includes(name))
      return {
        turn: clamp(drive.axis('steer') + touch('right') - touch('left'), -1, 1),
        gas: Math.max(touch('gas'), drive.axis('gas')),
        brake: Math.max(touch('brake'), drive.axis('brake')),
        boost: drive.down('boost') || keys.includes('boost'),
      }
    }
  }
}
