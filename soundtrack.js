const tracks = {
  lobby: "./assets/intro.mp3",
  intro: "./assets/game-intro.mp3",
  game: "./assets/concentration.mp3",
}
function trackName(state) {
  if (!state?.host) return null
  if (["lobby", "intro"].includes(state.stage)) return state.stage
  return ["bet", "lineup", "live", "review"].includes(state.stage) ? "game" : null
}
export function soundtrackCue(state) {
  const name = trackName(state)
  return name && `${state.code}:${state.num}:${name}`
}

// Keep one audio element across renders so incoming answers never restart music.
export class Soundtrack {
  constructor(audio, onError = () => {}) {
    this.audio = audio
    this.onError = onError
    this.enabled = false
    this.cue = null
    this.started = false
    this.playing = false
    this.request = 0
    audio.loop = false
    audio.preload = "none"
    audio.volume = 0.35
  }

  setEnabled(enabled) {
    // Unmuting always starts the current track from the beginning, even after it ended.
    if (enabled && !this.enabled) {
      this.audio.currentTime = 0
      this.started = false
    }
    this.enabled = enabled
    this.sync()
  }

  update(state) {
    const cue = soundtrackCue(state)
    if (cue !== this.cue) {
      this.request++
      this.audio.pause()
      this.audio.currentTime = 0
      this.cue = cue
      this.started = false
      this.playing = false
      if (cue) {
        const name = trackName(state)
        this.audio.src = tracks[name]
        this.audio.loop = name === "game"
      }
    }
    this.sync()
  }

  setDucked(ducked) {
    this.audio.volume = ducked ? 0.05 : 0.35
  }

  sync() {
    if (!this.enabled || !this.cue) {
      this.request++
      this.audio.pause()
      this.playing = false
      return
    }
    if (this.playing || (this.started && this.audio.ended)) return
    const request = ++this.request
    this.started = true
    this.playing = true
    this.audio.play().catch((error) => {
      if (request !== this.request) return
      this.playing = false
      this.enabled = false
      this.onError(error)
    })
  }
}
