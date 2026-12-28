import { getMedia, saveMedia } from "./media-store.js"
import { gameVideos } from "./games.js"
import { Soundtrack } from "./soundtrack.js"
export { soundtrackCue } from "./soundtrack.js"

class LocalPlayer {
  constructor(container, element) {
    this.container = container
    this.element = element
    this.enabled = false
    this.unlocked = false
    this.serial = 0
    this.key = null
    this.url = null
    this.element.muted = true
    this.status = document.createElement("p")
    this.status.setAttribute("role", "status")
    this.retry = document.createElement("button")
    this.retry.type = "button"
    this.retry.textContent = "Wiedergabe starten"
    this.retry.onclick = () => { this.unlocked = true; this.play() }
    this.restore = document.createElement("input")
    this.restore.type = "file"
    this.restore.setAttribute("aria-label", "Originaldatei auf diesem Gerät erneut auswählen")
    this.restore.onchange = async () => {
      if (!this.restore.files.length) return
      this.restore.disabled = true
      try {
        await saveMedia(this.restore.files[0], this.ref.kind, this.ref)
        this.key = null
        await this.load(this.cue)
      } catch (e) { this.status.textContent = e.message }
      finally { this.restore.disabled = false; this.restore.value = "" }
    }
    this.element.addEventListener("volumechange", () => {
      if (this.element.tagName === "VIDEO" && this.enabled === this.element.muted)
        this.onSoundChange?.(!this.element.muted)
    })
    this.element.onerror = () => {
      if (!this.url) return
      this.status.textContent = "Video kann nicht abgespielt werden. Bitte eine andere MP4- oder WebM-Datei auswählen."
    }
    container.replaceChildren(this.element, this.status, this.retry, this.restore)
  }
  enable(value) {
    this.enabled = value
    this.element.muted = !value
    if (value) {
      this.unlocked = true
    }
  }
  async play() {
    if (!this.url) return
    const serial = this.serial
    try {
      await this.element.play()
      if (serial !== this.serial) return
      this.retry.hidden = true
      this.status.textContent = this.ref.name
    } catch {
      if (serial !== this.serial) return
      this.status.textContent = "Browser wartet auf eine Freigabe. Bitte Wiedergabe starten."
      this.retry.hidden = false
    }
  }
  clear() {
    this.element.pause()
    this.element.removeAttribute("src")
    this.element.load()
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = null
  }
  async load(cue) {
    this.cue = cue
    if (this.key === (cue?.key ?? null)) return
    const serial = ++this.serial
    this.key = cue?.key ?? null
    this.clear()
    this.container.hidden = !cue
    this.retry.hidden = true
    this.restore.hidden = true
    if (!cue) return
    this.ref = cue.ref
    this.status.textContent = "Lokale Datei wird geladen …"
    try {
      const stored = await getMedia(cue.ref.id)
      if (serial !== this.serial) return
      if (!stored?.blob) {
        this.status.textContent = `„${cue.ref.name}“ fehlt auf diesem Gerät. Bitte erneut auswählen.`
        this.restore.accept = "video/mp4,video/webm"
        this.restore.hidden = false
        return
      }
      this.url = URL.createObjectURL(stored.blob)
      this.element.src = this.url
      this.element.muted = !this.enabled
      this.status.textContent = cue.ref.name
    } catch (e) {
      if (serial === this.serial) this.status.textContent = e.message
    }
  }
}
export class SoundtrackPlayer {
  constructor(container) {
    this.container = container
    this.element = document.createElement("audio")
    this.player = new Soundtrack(this.element, () => {
      this.onSoundChange?.(false)
      this.onError?.()
    })
    container.replaceChildren(this.element)
    container.hidden = true
  }
  enable(value) {
    this.player.setEnabled(value)
  }
  update(state) {
    this.player.update(state)
  }
  setDucked(value) { this.player.setDucked(value) }
}
export class AdminVideoPlayer extends LocalPlayer {
  constructor(container) {
    const element = document.createElement("video")
    element.controls = true
    element.playsInline = true
    element.preload = "metadata"
    super(container, element)
    element.onended = () => {
      this.status.textContent = this.index < this.refs.length - 1
        ? "Video beendet. Mit „Nächstes Video“ geht es weiter."
        : "Video beendet."
    }
    this.refs = []
    this.index = 0
    this.bar = document.createElement("div")
    this.bar.className = "video-bar"
    this.previous = this.control("Vorheriges Video", () => this.show(this.index - 1))
    this.counter = document.createElement("b")
    this.counter.setAttribute("aria-live", "polite")
    this.next = this.control("Nächstes Video", () => this.show(this.index + 1))
    this.expand = this.control("Vollbild", () => this.toggleFullscreen())
    this.bar.append(this.previous, this.counter, this.next, this.expand)
    container.append(this.bar)
    document.addEventListener("fullscreenchange", () => {
      this.expand.textContent = document.fullscreenElement === container ? "Vollbild verlassen" : "Vollbild"
    })
  }
  control(label, onclick) {
    const button = document.createElement("button")
    button.type = "button"
    button.textContent = label
    button.onclick = onclick
    return button
  }
  // The whole panel goes fullscreen so the next clip stays within reach.
  toggleFullscreen() {
    if (document.fullscreenElement === this.container) return document.exitFullscreen()
    if (this.container.requestFullscreen) return this.container.requestFullscreen().catch(() => {})
    this.element.webkitEnterFullscreen?.()
  }
  show(index) {
    this.index = Math.max(0, Math.min(index, this.refs.length - 1))
    // The position survives a reload during the game.
    try { sessionStorage.setItem("video-position", JSON.stringify([this.game, this.index])) } catch {}
    const ref = this.refs[this.index]
    this.previous.hidden = this.next.hidden = this.refs.length < 2
    this.previous.disabled = !this.index
    this.next.disabled = this.index >= this.refs.length - 1
    this.counter.textContent = `Video ${this.index + 1} von ${this.refs.length}`
    return this.load({ ref, key: `${this.game}:${this.index}:${ref.id}` })
  }
  update(state) {
    const refs = state?.host && state.stage === "live" ? gameVideos(state.game) : []
    if (!refs.length) {
      this.game = null
      // A replayed game starts again with its first clip.
      if (state) try { sessionStorage.removeItem("video-position") } catch {}
      if (document.fullscreenElement === this.container) document.exitFullscreen()
      return this.load(null)
    }
    const game = `${state.code}:${state.num}`
    if (game === this.game) return
    this.game = game
    this.refs = refs
    let position = 0
    try {
      const [saved, index] = JSON.parse(sessionStorage.getItem("video-position")) ?? []
      if (saved === game) position = index
    } catch {}
    return this.show(position)
  }
}
