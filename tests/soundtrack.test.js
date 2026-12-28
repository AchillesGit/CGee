import test from "node:test"
import assert from "node:assert/strict"
import { Soundtrack } from "../soundtrack.js"

const intro = { host: true, code: "12345678", num: 1, stage: "intro" }
const question = { ...intro, stage: "live", questionNo: 1, start: 100, game: { type: "quiz" } }
function setup(play = () => Promise.resolve()) {
  const audio = {
    currentTime: 0, ended: false, calls: 0,
    play() { this.calls++; return play() },
    pause() {},
  }
  const errors = []
  const track = new Soundtrack(audio, (e) => errors.push(e))
  return { audio, track, errors }
}

test("Game intros use their own track; gameplay loops continuously across questions and updates", () => {
  const { audio, track } = setup()
  track.update(intro)
  assert.equal(audio.calls, 0)
  track.setEnabled(true)
  assert.equal(audio.calls, 1)
  assert.equal(audio.loop, false)
  assert.equal(audio.src, "./assets/game-intro.mp3")
  audio.currentTime = 10
  for (let i = 0; i < 10; i++) track.update({ ...intro, revision: i })
  assert.equal(audio.currentTime, 10)
  assert.equal(audio.calls, 1)
  track.update({ ...intro, stage: "bet" })
  assert.equal(audio.src, "./assets/concentration.mp3")
  assert.equal(audio.loop, true)
  assert.equal(audio.calls, 2)
  audio.currentTime = 12
  for (const stage of ["lineup", "live", "review", "live"]) {
    track.update({ ...question, stage, questionNo: 2, start: 200 }, true)
    assert.equal(audio.calls, 2)
    assert.equal(audio.currentTime, 12)
  }
  track.update({ ...question, game: { type: "manual", video: { id: "clip" } } })
  assert.equal(audio.calls, 2)
  track.setDucked(true)
  assert.equal(audio.volume, 0.05)
  assert.equal(audio.currentTime, 12)
  track.setDucked(false)
  assert.equal(audio.volume, 0.35)
  for (const stage of ["result", "standings", "final"]) {
    track.update({ ...intro, stage })
    assert.equal(track.cue, null)
    assert.equal(audio.calls, 2)
  }
  track.update(intro)
  assert.equal(audio.src, "./assets/game-intro.mp3")
  assert.equal(audio.currentTime, 0)
  assert.equal(audio.calls, 3)
})

test("Unmuting restarts the current track and never starts music outside a cue", () => {
  const { audio, track } = setup()
  track.setEnabled(true)
  assert.equal(audio.calls, 0)
  track.update(question, true)
  audio.currentTime = 8
  track.setEnabled(false)
  track.update(question, true)
  assert.equal(audio.calls, 1)
  track.setEnabled(true)
  assert.equal(audio.calls, 2)
  assert.equal(audio.currentTime, 0)
  audio.currentTime = 5
  track.setEnabled(true)
  assert.equal(audio.currentTime, 5)
  assert.equal(audio.calls, 2)
})

test("The lobby plays the show intro once", () => {
  const { audio, track } = setup()
  track.setEnabled(true)
  track.update({ ...intro, num: 0, stage: "lobby" })
  assert.equal(audio.src, "./assets/intro.mp3")
  assert.equal(audio.loop, false)
  assert.equal(audio.calls, 1)
  track.update({ ...intro, num: 0, stage: "lobby", revision: 2 })
  assert.equal(audio.calls, 1)
  track.update(intro)
  assert.equal(audio.src, "./assets/game-intro.mp3")
  assert.equal(audio.calls, 2)
})

test("An ended intro is not restarted by updates, only by unmuting", () => {
  const { audio, track } = setup()
  track.setEnabled(true)
  track.update(intro)
  audio.ended = true
  track.update(intro)
  assert.equal(audio.calls, 1)
  track.setEnabled(false)
  track.setEnabled(true)
  assert.equal(audio.calls, 2)
  assert.equal(audio.currentTime, 0)
})

test("Playback failures reset the toggle; stale rejections do not mute a new cue", async () => {
  const error = new Error("Playback blocked")
  const { track, errors } = setup(() => Promise.reject(error))
  track.setEnabled(true)
  track.update(intro)
  await Promise.resolve()
  assert.equal(track.enabled, false)
  assert.deepEqual(errors, [error])

  let reject
  const next = setup(() => new Promise((resolve, fail) => { reject = fail }))
  next.track.setEnabled(true)
  next.track.update(intro)
  const oldReject = reject
  next.track.update(question, true)
  oldReject(error)
  await Promise.resolve()
  assert.equal(next.track.enabled, true)
  assert.deepEqual(next.errors, [])
})
