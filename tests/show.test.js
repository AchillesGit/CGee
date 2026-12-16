import test, { after, before } from "node:test"
import assert from "node:assert/strict"
import { database } from "../database.js"
import { defaultPlan, rank, templates } from "../games.js"

let db
before(async () => {
  db = await database()
})
after(async () => {
  await db.close()
})

async function setup(game, names = ["Lea", "Tom", "Kai"]) {
  const host = crypto.randomUUID(),
    ids = names.map(() => crypto.randomUUID())
  const room = await db.rpc(host, { room: "", action: "create", data: { ...defaultPlan, games: [game] } })
  const read = (id = host, tv = false) => db.rpc(id, { room, tv })
  async function doAction(action, detail = {}, actor = host) {
    const { num, stage } = await read()
    return db.rpc(actor, { room, action, data: { num, stage, ...detail } })
  }
  for (const [i, name] of names.entries()) await doAction("join", { name }, ids[i])
  async function bid(values) {
    await doAction("next")
    await doAction("bet")
    for (const [i, value] of values.entries()) await doAction("bid", { value }, ids[i])
  }
  return { host, ids, read, doAction, bid }
}

test("Room roles, hidden bids and validation", async () => {
  const { host, read, doAction, ids, bid } = await setup(templates.quiz)
  assert.equal(await read(crypto.randomUUID()), null)
  assert.equal((await read(host, true)).plan, null)
  await assert.rejects(doAction("join", { name: "lEA" }, crypto.randomUUID()), /vergeben/)
  await assert.rejects(doAction("next", {}, ids[1]), /Spielleitung/)
  await bid([17])
  await assert.rejects(doAction("join", { name: "Late" }, crypto.randomUUID()), /bereits/)
  await assert.rejects(doAction("bid", { value: 2 }, ids[0]), /weitere/)
  for (const value of [-1, 0.5, 101]) await assert.rejects(doAction("bid", { value }, ids[1]), /ungültig/)
  for (const view of [await read(), await read(host, true), await read(ids[2])]) {
    assert.equal(view.game.question, undefined)
    const p = view.players.find((p) => p.submitted)
    assert.equal(p.bid, null)
    assert.equal(p.chips, 100)
  }
  assert.equal((await read(ids[0])).players.find((p) => p.mine).bid, 17)
  await doAction("close")
  assert.equal((await read()).players.filter((p) => p.side).length, 1)
  await doAction("restart")
  assert.ok((await read()).players.every((p) => !p.submitted && p.chips === 100))
})

test("Highest bids, reassignment, refunds, correction and one settlement per round", async () => {
  const { read, bid, doAction } = await setup({ ...templates.manual, size: 1 })
  await bid([8, 3, 7])
  await doAction("close")
  const lineup = (await read()).players
  const side = (name) => lineup.find((p) => p.name === name).side
  assert.deepEqual(["Lea", "Tom", "Kai"].map(side), ["A", null, "B"])
  await assert.rejects(doAction("play", { sides: {} }), /Teams/)
  await doAction("play", { sides: Object.fromEntries(lineup.map((p) => [p.id, p.side])) })
  await doAction("score", { winner: "A", factor: 2 })
  assert.deepEqual(
    (await read()).players.map((p) => [p.name, p.points, p.chips]),
    [
      ["Lea", 17, 92],
      ["Kai", 0, 93],
      ["Tom", 0, 100],
    ],
  )
  await assert.rejects(doAction("score", { winner: "B", factor: 2 }))
  await doAction("undo")
  assert.ok((await read()).players.every((p) => !p.points && p.chips === 100))
  await doAction("score", { winner: "B", factor: 3 })
  const winner = (await read()).players[0]
  assert.equal(winner.points, 22)
  await doAction("standings")
  await doAction("adjust", { id: winner.id, points: 42, chips: 55 })
  await doAction("finish")
  const snapshot = await read()
  assert.equal(snapshot.stage, "final")
  assert.equal(snapshot.players[0].points, 42)
  assert.equal(snapshot.players[0].chips, 55)
  assert.equal(rank(snapshot.players, snapshot.players[2]), 2)
})
test("One against all with manual participation and no minimum bid", async () => {
  const { doAction, read, bid } = await setup({ ...templates.manual, mode: "solo" })
  await doAction("add", { name: "Mia" })
  await bid([12, 0, 1])
  const manual = (await read()).players.find((p) => p.manual)
  await doAction("bid", { id: manual.id, value: 2 })
  await doAction("close")
  const sides = Object.fromEntries((await read()).players.map((p) => [p.id, p.side]))
  assert.equal(Object.values(sides).filter((s) => s === "B").length, 3)
  await doAction("play", { sides })
  await doAction("score", { winner: "B", factor: 2 })
  assert.deepEqual(
    (await read()).players.map((p) => p.points),
    [5, 3, 1, 0],
  )
})
test("Shared countdown, fastest correct answer, nearest estimates and ties", async () => {
  const quiz = await setup(templates.quiz),
    estimate = await setup(templates.estimate)
  for (const room of [quiz, estimate]) {
    await room.bid([5, 6, 7])
    await room.doAction("close")
    await room.doAction("play")
    assert.equal((await room.read(room.ids[0])).game.answer, undefined)
    await assert.rejects(room.doAction("answer", { value: 1 }, room.ids[0]), /Start/)
  }
  await new Promise((resolve) => setTimeout(resolve, 5050))
  for (const [room, answers, expected] of [
    [quiz, [0, 1, 1], ["Tom"]],
    [estimate, [40080, 40070, 40500], ["Tom", "Lea"]],
  ]) {
    for (const [i, value] of answers.entries()) await room.doAction("answer", { value }, room.ids[i])
    await assert.rejects(room.doAction("answer", { value: 1 }, room.ids[0]))
    assert.ok((await room.read()).players.every((p) => p.reply === null))
    await room.doAction("score", { factor: 2 })
    const result = await room.read(room.ids[0])
    assert.deepEqual(
      result.players.filter((p) => p.won).map((p) => p.name),
      expected,
    )
    assert.ok(result.players.every((p) => p.ms >= 0))
    assert.ok(result.game.answer !== undefined)
  }
})
