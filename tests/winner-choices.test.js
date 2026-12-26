import test from "node:test"
import assert from "node:assert/strict"

globalThis.location = { href: "http://localhost/" }
const { manualChoices } = await import("../views.js")
const players = [
  { id: "anna", name: "Anna", side: "A", place: 1 },
  { id: "bert", name: "Bert", side: "B", place: 1 },
  { id: "cora", name: "Cora", side: null, place: null },
]

test("Team corrections preselect ties, one winner or no winner without selecting spectators", () => {
  const state = { host: true, game: { mode: "teams" }, players }
  const tied = manualChoices(state, true)
  assert.match(tied, /value="tie" checked/)
  assert.doesNotMatch(tied, /value="[AB]" checked/)
  const single = manualChoices({ ...state, players: players.map((p) => ({ ...p, place: p.side === "A" ? 1 : 2 })) }, true)
  assert.match(single, /value="A" checked/)
  assert.doesNotMatch(single, /value="tie" checked/)
  const none = manualChoices({ ...state, players: players.map((p) => ({ ...p, place: null })) }, true)
  assert.match(none, /value="" checked/)
  // The normal manual scoring form still starts with no preset or extra fallback choices.
  const normal = manualChoices(state)
  assert.doesNotMatch(normal, /checked|value="tie"/)
})

test("Free-for-all corrections preserve tied winners and tiered placements", () => {
  const state = { host: true, game: { mode: "all" }, players: players.map((p) => ({ ...p, side: "single" })) }
  const tied = manualChoices(state, true)
  assert.match(tied, /value="anna" checked/)
  assert.match(tied, /value="bert" checked/)
  assert.doesNotMatch(tied, /value="cora" checked/)
  const tiered = manualChoices({ ...state, game: { mode: "all", tiered: true }, players: state.players.map((p, i) => ({ ...p, place: i+1 })) }, true)
  for (const [i, id] of ["anna", "bert", "cora"].entries())
    assert.match(tiered, new RegExp(`<select name="${id}">[^]*?<option value="${i+1}" selected>`))
})
