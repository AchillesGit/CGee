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

test("Intro and each revealed question play once; other phases stay silent", () => {
  const { audio, track } = setup()
  track.update(intro)
  assert.equal(audio.calls, 0)
  track.setEnabled(true)
  assert.equal(audio.calls, 1)
  assert.equal(audio.loop, false)
  audio.currentTime = 10
  for (let i = 0; i < 10; i++) track.update({ ...intro, revision: i })
  assert.equal(audio.currentTime, 10)
  assert.equal(audio.calls, 1)
  for (const stage of ["bet", "lineup", "result", "review", "standings", "final", "lobby"]) {
    track.update({ ...intro, stage })
    assert.equal(audio.currentTime, 0)
    assert.equal(audio.calls, 1)
  }
  track.update(question, false)
  assert.equal(audio.calls, 1)
  track.update(question, true)
  assert.equal(audio.calls, 2)
  audio.currentTime = 12
  audio.ended = true
  for (let i = 0; i < 10; i++) track.update(question, true)
  assert.equal(audio.calls, 2)
  track.setEnabled(false)
  track.setEnabled(true)
  assert.equal(audio.calls, 2)
  track.update({ ...question, questionNo: 2, start: 200 }, true)
  assert.equal(audio.calls, 3)
  assert.equal(audio.currentTime, 0)
  track.update({ ...question, game: { type: "manual" } }, true)
  assert.equal(audio.calls, 3)
  track.update(null)
})

test("Mute resumes an unfinished cue and never starts music outside a cue", () => {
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
  assert.equal(audio.currentTime, 8)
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
