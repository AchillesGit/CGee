// Only video IDs from known YouTube hosts reach the iframe URL.
export function youtubeId(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== "https:") return null
    const host = url.hostname.replace(/^www\./, "")
    const id = host === "youtu.be" ? url.pathname.slice(1) :
      ["youtube.com", "m.youtube.com"].includes(host) ?
        (url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1]) : null
    return /^[\w-]{11}$/.test(id ?? "") ? id : null
  } catch { return null }
}

export function soundtrackCue(state) {
  if (!state) return null
  // The first announcement is the opening. The second track follows each presentation.
  const kind = state.stage === "intro" && state.num === 1 ? "intro" :
    ( ["bet", "lineup"].includes(state.stage) || (state.stage === "live" && state.questionNo === 1) ) ? "game" : null
  const id = kind && youtubeId(state.soundtracks?.[kind])
  return id ? { id, kind, key: `${state.code}:${state.num}:${kind}:${id}` } : null
}

export class SoundtrackPlayer {
  constructor(container) {
    this.container = container
    this.enabled = false
    this.key = null
  }
  enable(value) {
    this.enabled = value
    this.sync()
  }
  update(state) {
    this.cue = soundtrackCue(state)
    this.sync()
  }
  sync() {
    const cue = this.enabled && this.cue
    if (!cue) {
      this.container.replaceChildren()
      this.container.hidden = true
      this.key = null
      return
    }
    if (this.key === cue.key) return
    this.key = cue.key
    const title = document.createElement("strong")
    title.textContent = cue.kind === "intro" ? "Eröffnungs-Soundtrack" : "Spiel-Soundtrack"
    const frame = document.createElement("iframe")
    frame.title = title.textContent + " · YouTube"
    frame.src = `https://www.youtube-nocookie.com/embed/${cue.id}?autoplay=1&playsinline=1`
    frame.allow = "autoplay; encrypted-media; fullscreen"
    frame.referrerPolicy = "strict-origin-when-cross-origin"
    frame.allowFullscreen = true
    const hint = document.createElement("small")
    hint.textContent = "Falls nötig, im Player auf Play drücken. Zum Stoppen oben den Ton ausschalten."
    const link = document.createElement("a")
    link.href = `https://www.youtube.com/watch?v=${cue.id}`
    link.target = "_blank"
    link.rel = "noopener noreferrer"
    link.textContent = "Bei Wiedergabeproblemen auf YouTube öffnen ↗"
    this.container.replaceChildren(title, frame, hint, link)
    this.container.hidden = false
  }
}
