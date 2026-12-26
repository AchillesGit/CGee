import test from "node:test"
import assert from "node:assert/strict"
import { soundtrackCue, SoundtrackPlayer } from "../soundtracks.js"
import { validateFile, mediaLimits } from "../media-store.js"
import { upgradePlan } from "../games.js"
const ref = { id: "local-audio", kind: "audio", name: "party.mp3", size: 100 }
const state = { host: true, code: "AABBCCDD", num: 1, questionNo: 1, game: { music: "custom", audio: ref } }

test("Fixed tracks are admin-only and game cues survive question changes and videos", () => {
  const intro = { ...state, stage: "intro" }
  const question = { ...state, stage: "live", start: 100, game: { type: "quiz" } }
  assert.ok(soundtrackCue(intro))
  assert.notEqual(soundtrackCue(intro), soundtrackCue({ ...intro, num: 2 }))
  const cue = soundtrackCue(question)
  assert.ok(cue)
  assert.equal(soundtrackCue({ ...question, questionNo: 2 }, true), cue)
  for (const stage of ["bet", "lineup", "review"])
    assert.equal(soundtrackCue({ ...state, stage }), cue)
  for (const stage of ["lobby", "result", "standings", "final"])
    assert.equal(soundtrackCue({ ...state, stage }), null)
  assert.equal(soundtrackCue({ ...question, host: false }, true), null)
  assert.equal(soundtrackCue({ ...question, game: { type: "manual", video: { id: "clip" } } }), cue)
})

test("File imports enforce media type and local size limits", () => {
  assert.throws(() => validateFile({ type: "audio/mp4", size: 1200 }, "audio"), /MP4/)
  validateFile({ type: "video/mp4", size: 1200 }, "video")
  assert.throws(() => validateFile({ type: "video/quicktime", size: 100 }, "video"), /MP4/)
  assert.throws(() => validateFile({ type: "video/mp4", size: mediaLimits.video + 1 }, "video"), /200 MB/)
  assert.equal(mediaLimits.audio, undefined)
  assert.throws(() => validateFile({ type: "video/mp4", size: 0 }, "video"), /leer/)
})

test("Reused plans discard all custom audio while preserving videos and questions", () => {
  const plan = upgradePlan({ games: [
    { music: "default" }, { music: "custom", audio: ref, video: { id: "clip" }, questions: [{ question: "Frage?", answer: 42 }] }, {},
  ], soundtracks: { intro: "https://youtu.be/old", game: ref } })
  assert.equal(plan.soundtracks, undefined)
  assert.deepEqual(plan.games.map((g) => g.music), ["off", "off", "off"])
  assert.ok(plan.games.every((g) => g.audio === ""))
  assert.deepEqual(plan.games[1].video, { id: "clip" })
  assert.deepEqual(plan.games[1].questions, [{ question: "Frage?", answer: 42 }])
})


test("Music stays invisible and the sound toggle can retry blocked playback", async () => {
  const previous = globalThis.document
  let rejectPlayback = false
  globalThis.document = {
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(), currentTime: 0, ended: false, calls: 0,
        setAttribute(name, value) { this[name] = value },
        getAttribute(name) { return this[name] ?? null },
        pause() {},
        play() { this.calls++; return rejectPlayback ? Promise.reject(new Error("blocked")) : Promise.resolve() },
      }
    },
  }
  try {
    const container = { replaceChildren(...children) { this.children = children } }
    const player = new SoundtrackPlayer(container)
    player.onSoundChange = (enabled) => player.enable(enabled)
    let failures = 0
    player.onError = () => failures++
    player.update({ ...state, host: false, stage: "intro" })
    assert.equal(player.element.src, undefined)
    assert.equal(container.hidden, true)
    player.update({ ...state, stage: "intro" })
    assert.equal(player.element.src, "./assets/intro.mp3")
    assert.equal(player.element.loop, false)
    assert.equal(player.element.preload, "none")
    assert.equal(container.children.some((element) => element.tagName === "INPUT"), false)
    rejectPlayback = true
    player.enable(true)
    await Promise.resolve()
    assert.equal(player.player.enabled, false)
    assert.equal(container.hidden, true)
    assert.equal(failures, 1)
    rejectPlayback = false
    player.enable(true)
    await Promise.resolve()
    assert.equal(player.player.enabled, true)
    assert.equal(container.hidden, true)
    assert.deepEqual(container.children.map((element) => element.tagName), ["AUDIO"])
    assert.equal(player.element.calls, 2)
    player.update({ ...state, stage: "intro" })
    assert.equal(player.element.calls, 2)
    player.update({ ...state, stage: "live", game: { type: "manual", video: { id: "clip" } } }, true)
    assert.equal(container.hidden, true)
    assert.equal(player.element.src, "./assets/concentration.mp3")
    assert.equal(player.element.loop, true)
  } finally { globalThis.document = previous }
})
