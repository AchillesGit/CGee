import test, { before, after } from "node:test"
import assert from "node:assert/strict"
import { database } from "../database.js"
import { defaultPlan, gameVideos, renewPlan, templates, upgradePlan } from "../games.js"
import { content } from "../views.js"

let db
before(async () => { db = await database() })
after(async () => { await db.close() })

const video = (n) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, kind: "video", name: `clip${n}.mp4`, size: 2048 })
const wave = (extra = {}) => ({ ...templates.wavelength, ...extra })
const scales = (n) => Array.from({ length: n }, (_, i) => ({ left: "L" + i, right: "R" + i }))

// Four players bid; the two highest bids lead teams A and B.
async function setup(games, { manual = [] } = {}) {
  const host = crypto.randomUUID(), users = {}
  const plan = { ...defaultPlan, playerCount: null, games: [games].flat() }
  const room = await db.rpc(host, { action: "create", data: plan })
  const read = (id = host) => db.rpc(id, { room })
  const act = async (action, data = {}, actor = host) => {
    const { stage, num, questionNo, attempt } = await read()
    return db.rpc(actor, { room, action, data: { stage, num, questionNo, attempt, ...data } })
  }
  for (const name of ["Ada", "Ben", "Cem", "Dia"]) {
    if (manual.includes(name)) await act("add", { name })
    else await act("join", { name }, (users[name] = crypto.randomUUID()))
  }
  const accounts = {}
  for (const p of (await read()).players) accounts[p.id] = users[p.name]
  const play = async (size = 2) => {
    await act("next")
    await act("bet")
    for (const [i, p] of (await read()).players.entries())
      if (i < size * 2) await act("bid", { value: 20 - i, id: p.id }, accounts[p.id] ?? host)
    await act("close")
    await act("play", { sides: Object.fromEntries((await read()).players.map((p) => [p.id, p.side])) })
  }
  return { host, read, act, play, accounts, plan }
}
const zone = (target, off) => (target + off <= 100 ? target + off : target - off)

test("Only the clue giver learns the target; only the guessing team moves and locks the pointer", async () => {
  const r = await setup(wave())
  await r.play()
  const s = await r.read()
  const { turn, side, giver, phase } = s.event
  assert.deepEqual([turn, side, phase, s.event.pointer], [0, "A", "guess", 50])
  assert.deepEqual(s.game.scale, defaultPlan.games[5].scales[0])
  assert.equal(s.game.scales, undefined)
  for (const [id, account] of Object.entries(r.accounts))
    assert.equal("target" in (await r.read(account)).event, id === giver)
  assert.equal("target" in s.event, false)
  assert.equal("target" in (await db.rpc(r.host, { room: s.code, tv: true })).event, false)

  const guesser = s.players.find((p) => p.side === "A" && p.id !== giver)
  const rival = s.players.find((p) => p.side === "B")
  await assert.rejects(r.act("wavePoint", { turn, value: 10 }, r.accounts[giver]), /ratende Team/)
  await assert.rejects(r.act("waveLock", { turn, value: 10 }, r.accounts[rival.id]), /ratende Team/)
  await assert.rejects(r.act("waveClue", { turn, show: true }, r.accounts[guesser.id]), /Spielleitung/)
  for (const value of [-1, 101, 2.5, null])
    await assert.rejects(r.act("wavePoint", { turn, value }, r.accounts[guesser.id]), /Zeigerstellung/)
  await assert.rejects(r.act("waveNext", { turn }), /zuerst/)
  await assert.rejects(r.act("score", {}), /Spielzähler/)
  await r.act("wavePoint", { turn, value: 33 }, r.accounts[guesser.id])
  assert.equal((await r.read(r.accounts[rival.id])).event.pointer, 33)

  await r.act("waveClue", { turn, show: true })
  const { target } = (await r.read()).event
  assert.ok(target >= 5 && target <= 95)
  assert.equal("target" in (await r.read(r.accounts[guesser.id])).event, false)
  await r.act("waveClue", { turn, show: false })
  assert.equal("target" in (await r.read()).event, false)
  await r.act("waveLock", { turn, value: target }, r.accounts[guesser.id])
  const open = await r.read(r.accounts[rival.id])
  assert.equal(open.event.target, target)
  assert.equal(open.event.score, 4)
  assert.deepEqual(open.players.filter((p) => p.side === "A").map((p) => p.hits), [4, 4])
  await assert.rejects(r.act("waveLock", { turn, value: target }, r.accounts[guesser.id]), /festgelegt/)
  await assert.rejects(r.act("waveNext", { turn }, r.accounts[guesser.id]), /Spielleitung/)
  await r.act("waveNext", { turn })
  assert.equal((await r.read()).event.side, "B")
  await assert.rejects(r.act("waveNext", { turn }), /geändert/)
})

test("Zones score 4/3/2/0, clue givers rotate and the higher total wins after equal turns", async () => {
  const r = await setup(wave({ scales: scales(10), regularCount: 8 }))
  await r.play()
  const offs = [[0, 4], [13, 0], [2, 4], [3, 3], [7, 3], [8, 2], [12, 2], [40, 0]]
  const givers = { A: [], B: [] }
  for (const [turn, [off, score]] of offs.entries()) {
    const s = await r.read()
    assert.equal(s.event.turn, turn)
    givers[s.event.side].push(s.event.giver)
    const { target } = (await r.read(r.accounts[s.event.giver])).event
    await r.act("waveLock", { turn, value: zone(target, off) })
    assert.equal((await r.read()).event.score, score, "distance " + off)
    await r.act("waveNext", { turn })
  }
  for (const [a, b, c, d] of Object.values(givers)) {
    assert.notEqual(a, b)
    assert.deepEqual([a, b], [c, d])
  }
  const s = await r.read()
  assert.equal(s.stage, "result")
  assert.deepEqual(s.players.map((p) => [p.side, p.points, p.hits]), [["A", 10, 13], ["A", 10, 13], ["B", 0, 5], ["B", 0, 5]])
  assert.deepEqual(s.players.map((p) => p.chips), [80, 82, 81, 83])
  await r.act("restart")
  assert.ok((await r.read()).players.every((p) => p.points === 0 && p.hits === 0 && p.chips === 100))
})

test("Ties use spare scales in pairs, then the manual decision", async () => {
  const r = await setup(wave({ scales: scales(4), regularCount: 2 }))
  await r.play()
  for (let turn = 0; turn < 4; turn++) {
    const { giver } = (await r.read()).event
    const { target } = (await r.read(r.accounts[giver])).event
    await r.act("waveLock", { turn, value: target })
    await r.act("waveNext", { turn })
    assert.equal((await r.read()).stage, turn < 3 ? "live" : "tiebreak")
  }
  await r.act("resolveTie", { winner: "B" })
  assert.deepEqual((await r.read()).players.map((p) => [p.side, p.points]), [["B", 10], ["B", 10], ["A", 0], ["A", 0]])
})

test("A team of one gets its clue from the host; people without a phone are flagged without leaking", async () => {
  const single = await setup(wave({ size: 1 }))
  await single.play(1)
  const s = await single.read()
  assert.equal(s.event.giver, null)
  assert.equal("target" in s.event, false)
  await single.act("waveLock", { turn: 0, value: 50 }, single.accounts[s.players.find((p) => p.side === "A").id])

  const manual = await setup(wave({ fixed: false, scales: scales(2), regularCount: 2 }), { manual: ["Ada", "Ben", "Cem", "Dia"] })
  await manual.play()
  const m = await manual.read()
  assert.ok(m.players.find((p) => p.id === m.event.giver).manual)
  assert.equal("target" in m.event, false)
  for (const off of [0, 30]) {
    const { turn } = (await manual.read()).event
    await manual.act("waveClue", { turn, show: true })
    const { target } = (await manual.read()).event
    await manual.act("waveLock", { turn, value: zone(target, off) })
    await manual.act("waveNext", { turn })
  }
  // Without fixed points the stake counts: base 1 + bid × 2.
  assert.deepEqual((await manual.read()).players.map((p) => p.points), [41, 37, 0, 0])
})

test("Scales are validated", async () => {
  for (const extra of [{ scales: scales(3), regularCount: 2 }, { scales: scales(4), regularCount: 3 }, { scales: scales(2), regularCount: 4 },
    { scales: [], regularCount: 2 }, { scales: [{ left: "", right: "x" }, { left: "a", right: "b" }], regularCount: 2 }, { mode: "all" }, { scales: null }])
    await assert.rejects(setup(wave(extra)), /Skalen/)
})

test("One game holds several videos, hidden from players", async () => {
  const videos = [video(1), video(2), video(3)]
  for (const game of [{ ...templates.laughter, size: 2, videos }, { ...templates.manual, videos }]) {
    const r = await setup(game)
    await r.play()
    const s = await r.read()
    assert.equal(s.count, 1)
    assert.deepEqual(gameVideos(s.game), videos)
    const player = await r.read(Object.values(r.accounts)[0])
    assert.equal(player.game.videos, undefined)
    assert.equal(player.game.hasVideo, true)
  }
  assert.deepEqual(gameVideos({ video: video(1) }), [video(1)])
  assert.deepEqual(gameVideos({ video: "" }), [])
  for (const bad of [[{ ...video(1), url: "x" }], [""], "clip", [{ ...video(1), kind: "audio" }]])
    await assert.rejects(setup({ ...templates.laughter, videos: bad }), /Medien/)
  await assert.rejects(setup({ ...templates.laughter, videos: Array(51).fill(video(1)) }), /50 Videos/)
  await assert.rejects(setup({ ...templates.quiz, videos }), /Medien/)
})

test("The score list below a question ranks by this game, not by the show total", () => {
  const player = (name, points, hits) => ({ id: name, name, points, hits, side: "single", chips: 1, gained: 0, answered: true, reply: 1, questionPlace: 1 })
  const state = {
    stage: "review", num: 1, count: 1, questionNo: 1, event: {},
    players: [player("Erster", 50, 2), player("Zweiter", 20, 12), player("Dritter", 10, 7)],
    game: { type: "estimate", mode: "all", title: "x", rules: "", questionCount: 2, estimatePoints: true, answer: 1, question: "?", prize: 1 },
  }
  const html = content(state).split("Spielstand")[1]
  assert.deepEqual(html.match(/\d+ Schätzpunkte/g), ["12 Schätzpunkte", "7 Schätzpunkte", "2 Schätzpunkte"])
})

test("Saved plans lose the revealing example and gain the new game; running shows stay editable", async () => {
  assert.ok(!JSON.stringify(defaultPlan).includes("10:24"))
  const old = structuredClone(defaultPlan)
  old.games[0].questions[7].question = "Dauer? (Minuten:Sekunden, z. B. 10:24)"
  const { scales: _, regularCount: __, ...rest } = old.games[5]
  old.games[5] = { ...rest, type: "manual", prize: 33, rules: "Gespielt wird separat über Skalenduell.", hostNotes: "Eigene Notiz" }
  const renewed = renewPlan(old)
  assert.equal(renewed.games[0].questions[7].question, "Dauer? (Minuten:Sekunden, z. B. 3:45)")
  assert.equal(renewed.games[5].type, "wavelength")
  assert.equal(renewed.games[5].prize, 33)
  assert.equal(renewed.games[5].hostNotes, "Eigene Notiz")
  await db.rpc(crypto.randomUUID(), { action: "create", data: renewed })

  const r = await setup([{ ...old.games[0], mode: "all" }, old.games[5]])
  await r.act("next")
  await r.act("skip")
  const { plan } = await r.read()
  await r.act("configure", { plan: upgradePlan({ ...plan, title: "Neu" }) })
  assert.equal((await r.read()).title, "Neu")
})
