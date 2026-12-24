import { getMedia, saveMedia } from "./media-store.js"

export function soundtrackCue(state) {
  if (!state?.host || state.game?.video) return null
  const kind = state.stage === "intro" && state.num === 1 ? "intro" :
    ["bet", "lineup", "live", "review"].includes(state.stage) ? "game" : null
  if (!kind || (kind === "game" && state.game?.music === "off")) return null
  const ref = kind === "game" && state.game?.music === "custom" ? state.game.audio : state.soundtracks?.[kind]
  return ref?.kind === "audio" && ref.id ? { ref, key: `${state.code}:${state.num}:${kind}:${ref.id}` } : null
}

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
      this.status.textContent = "Datei kann im Browser nicht abgespielt werden. Bitte vor der Show testen; Videos als MP4 mit H.264/AAC exportieren."
    }
    container.replaceChildren(this.element, this.status, this.retry, this.restore)
  }
  enable(value) {
    this.enabled = value
    this.element.muted = !value
    if (value) {
      this.unlocked = true
      if (this.element.tagName === "AUDIO") this.play()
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
        this.status.textContent = `„${cue.ref.name}“ fehlt auf diesem Gerät. Originaldatei erneut auswählen. Sie wird nicht hochgeladen.`
        this.restore.accept = cue.ref.kind === "video" ? "video/mp4,video/webm" : "audio/*"
        this.restore.hidden = false
        return
      }
      this.url = URL.createObjectURL(stored.blob)
      this.element.src = this.url
      this.element.muted = !this.enabled
      this.status.textContent = cue.ref.name
      if (this.element.tagName === "AUDIO" && this.unlocked) await this.play()
    } catch (e) {
      if (serial === this.serial) this.status.textContent = e.message
    }
  }
}
export class SoundtrackPlayer extends LocalPlayer {
  constructor(container) {
    const element = document.createElement("audio")
    element.loop = true
    element.preload = "none"
    super(container, element)
  }
  update(state) { return this.load(soundtrackCue(state)) }
}
export class AdminVideoPlayer extends LocalPlayer {
  constructor(container) {
    const element = document.createElement("video")
    element.controls = true
    element.playsInline = true
    element.preload = "metadata"
    super(container, element)
    element.onended = () => { this.status.textContent = "Video beendet. Gewinner unten auswählen und auswerten. Danach startet die Spielleitung die nächste Runde." }
  }
  update(state) {
    const ref = state?.host && state.stage === "live" && state.game?.video
    return this.load(ref ? { ref, key: `${state.code}:${state.num}:${ref.id}` } : null)
  }
}
