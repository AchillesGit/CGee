export function soundtrackCue(state, questionVisible = false) {
  if (!state?.host) return null
  return state.stage === "intro"
    ? `${state.code}:${state.num}:intro`
    : state.stage === "live" && state.game?.type !== "manual" && !state.game?.video && questionVisible
      ? `${state.code}:${state.num}:question:${state.questionNo}:${state.start}`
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
    }
    this.sync()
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
