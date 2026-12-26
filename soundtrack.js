export function soundtrackCue(state) {
  if (!state?.host) return null
  return state.stage === "intro"
    ? `${state.code}:${state.num}:intro`
    : ["bet", "lineup", "live", "review"].includes(state.stage)
      ? `${state.code}:${state.num}:game`
      : null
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
    this.enabled = enabled
    this.sync()
  }

  update(state, questionVisible = false) {
    const cue = soundtrackCue(state, questionVisible)
    if (cue !== this.cue) {
      this.request++
      this.audio.pause()
      this.audio.currentTime = 0
      this.cue = cue
      this.started = false
      this.playing = false
      if (cue) {
        const intro = state.stage === "intro"
        this.audio.src = intro ? "./assets/intro.mp3" : "./assets/concentration.mp3"
        this.audio.loop = !intro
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
