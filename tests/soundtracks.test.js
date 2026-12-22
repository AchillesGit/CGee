import test from "node:test"
import assert from "node:assert/strict"
import { youtubeId, soundtrackCue, SoundtrackPlayer } from "../soundtracks.js"

const intro = "https://youtu.be/fFfawBdGNm0?is=nXf8g2SsxFHgYic6"
const game = "https://www.youtube.com/watch?v=cCIK56XIrO4"
const state = { code: "AABBCCDD", num: 1, questionNo: 1, soundtracks: { intro, game } }

test("YouTube links support shared and watch URLs and reject unsafe sources", () => {
  assert.equal(youtubeId(intro), "fFfawBdGNm0")
  assert.equal(youtubeId(game), "cCIK56XIrO4")
  assert.equal(youtubeId("https://youtube.com/shorts/cCIK56XIrO4"), "cCIK56XIrO4")
  for (const link of ["", "javascript:alert(1)", "http://youtu.be/cCIK56XIrO4", "https://youtube.com.example.org/watch?v=cCIK56XIrO4", "https://youtu.be/invalid"]) {
    assert.equal(youtubeId(link), null)
  }
})

test("Music follows the opening and each presentation without restarting for later questions", () => {
  assert.equal(soundtrackCue({ ...state, stage: "intro" }).kind, "intro")
  assert.equal(soundtrackCue({ ...state, stage: "intro", num: 2 }), null)
  const cue = soundtrackCue({ ...state, stage: "bet" })
  assert.equal(cue.kind, "game")
  assert.equal(soundtrackCue({ ...state, stage: "lineup" }).key, cue.key)
  assert.equal(soundtrackCue({ ...state, stage: "live" }).key, cue.key)
  assert.notEqual(soundtrackCue({ ...state, num: 2, stage: "live" }).key, cue.key)
  for (const stage of ["lobby", "review", "result", "standings", "final"]) {
    assert.equal(soundtrackCue({ ...state, stage }), null)
  }
  assert.equal(soundtrackCue({ ...state, stage: "live", questionNo: 2 }), null)
  assert.equal(soundtrackCue({ ...state, stage: "bet", soundtracks: { game: "" } }), null)
  assert.equal(soundtrackCue(null), null)
})

test("Disabled music never creates a third party frame", () => {
  let cleared = 0
  const container = { replaceChildren() { cleared++ } }
  const player = new SoundtrackPlayer(container)
  player.update({ ...state, stage: "intro" })
  assert.equal(container.hidden, true)
  assert.equal(cleared, 1)
  assert.equal(player.key, null)
})
