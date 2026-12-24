import test from "node:test"
import assert from "node:assert/strict"
import { soundtrackCue } from "../soundtracks.js"
import { validateFile, mediaLimits } from "../media-store.js"
import { upgradePlan } from "../games.js"
const ref = { id: "local-audio", kind: "audio", name: "party.mp3", size: 100 }
const state = { host: true, code: "AABBCCDD", num: 1, questionNo: 1, game: {}, soundtracks: { intro: ref, game: ref } }

test("Music loops across questions and review, obeys game overrides, and never loads on phones or video rounds", () => {
  assert.ok(soundtrackCue({ ...state, stage: "intro" }))
  assert.equal(soundtrackCue({ ...state, stage: "intro", num: 2 }), null)
  const cue = soundtrackCue({ ...state, stage: "live" })
  for (const stage of ["bet", "lineup", "live", "review"]) assert.equal(soundtrackCue({ ...state, stage }).key, cue.key)
  assert.equal(soundtrackCue({ ...state, stage: "live", questionNo: 2 }).key, cue.key)
  for (const stage of ["lobby", "result", "standings", "final"]) assert.equal(soundtrackCue({ ...state, stage }), null)
  for (const game of [{ video: { id: "clip" } }, { music: "off" }]) assert.equal(soundtrackCue({ ...state, stage: "live", game }), null)
  assert.equal(soundtrackCue({ ...state, stage: "live", host: false }), null)
  assert.equal(soundtrackCue({ ...state, stage: "live", game: { music: "custom", audio: { ...ref, id: "override" } } }).ref.id, "override")
  assert.equal(soundtrackCue({ ...state, stage: "live", soundtracks: { game: "https://youtu.be/old" } }), null)
})

test("File imports enforce media type and local size limits", () => {
  validateFile({ type: "audio/mp4", size: 1200 }, "audio")
  validateFile({ type: "video/mp4", size: 1200 }, "video")
  assert.throws(() => validateFile({ type: "video/quicktime", size: 100 }, "video"), /MP4/)
  assert.throws(() => validateFile({ type: "video/mp4", size: mediaLimits.video + 1 }, "video"), /200 MB/)
  assert.throws(() => validateFile({ type: "audio/mpeg", size: mediaLimits.audio + 1 }, "audio"), /30 MB/)
  assert.throws(() => validateFile({ type: "audio/mpeg", size: 0 }, "audio"), /leer/)
})

test("Reused plans remove legacy YouTube tracks while keeping local files", () => {
  const plan = upgradePlan({ games: [], soundtracks: { intro: "https://youtu.be/old", game: ref } })
  assert.equal(plan.soundtracks.intro, "")
  assert.deepEqual(plan.soundtracks.game, ref)
})
