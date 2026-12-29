// Only game-initiated fullscreen can reserve Escape. The OS keeps control
// of its own fullscreen shortcut and the long-press escape hatch.
type EscKeyboard = {
  lock(keys: string[]): Promise<void>
  unlock(): void
}
const doublePressMs = 500

export function setupFullscreen(button: HTMLButtonElement, message: HTMLElement, onExit: () => void) {
  const keyboard = (navigator as Navigator & { keyboard?: EscKeyboard }).keyboard
  const display = matchMedia('(display-mode: fullscreen)')
  let lastEscape = -Infinity
  let pending = false
  let messageTimer = 0

  const reset = () => {
    lastEscape = -Infinity
  }
  function sync() {
    const full = !!document.fullscreenElement
    button.hidden = full || display.matches
    button.disabled = pending
    const setting = document.querySelector<HTMLInputElement>('#fullscreen')
    if (setting) {
      setting.checked = button.hidden
      setting.disabled = pending || (!full && (display.matches || !document.fullscreenEnabled))
    }
  }
  function notify(text: string) {
    clearTimeout(messageTimer)
    message.textContent = text
    messageTimer = window.setTimeout(() => {
      message.textContent = ''
    }, 3200)
  }
  async function set(enabled: boolean) {
    if (pending) return
    reset()
    pending = true
    message.textContent = ''
    try {
      if (enabled && !document.fullscreenElement) await document.documentElement.requestFullscreen()
      else if (!enabled && document.fullscreenElement) await document.exitFullscreen()
    } catch {
      notify(enabled ? 'Tarayıcı tam ekranı açamadı.' : 'Tam ekrandan çıkmak için Esc tuşunu basılı tut.')
    } finally {
      pending = false
      sync()
    }
  }
  document.addEventListener('fullscreenchange', () => {
    reset()
    sync()
    // Enter and exit may both queue before the next animation frame.
    // Always honour the final document state, even for an immediate exit.
    if (!document.fullscreenElement) {
      keyboard?.unlock?.()
      message.textContent = ''
      onExit()
    } else if (keyboard?.lock) {
      // Request just Escape, leaving every other browser shortcut alone.
      void keyboard.lock(['Escape']).catch(() => {
        if (document.fullscreenElement) notify('Duraklatmak için P tuşunu kullanabilirsin.')
      })
    }
  })
  display.addEventListener('change', sync)
  window.addEventListener('blur', reset)
  document.addEventListener('pointerdown', reset, true)
  button.onclick = (event) => {
    event.stopPropagation()
    button.blur()
    void set(true)
  }
  sync()
  return {
    bind(setting: HTMLInputElement) {
      setting.onchange = () => void set(setting.checked)
      sync()
    },
    // Handle the second press before the pause menu can resume the race.
    consume(event: KeyboardEvent) {
      if (event.code !== 'Escape' || event.altKey || event.ctrlKey || event.metaKey) {
        reset()
        return false
      }
      if (event.repeat) return true
      if (!document.fullscreenElement) return false
      event.preventDefault()
      if (event.timeStamp - lastEscape <= doublePressMs) {
        void set(false)
        return true
      }
      lastEscape = event.timeStamp
      return false
    },
  }
}
