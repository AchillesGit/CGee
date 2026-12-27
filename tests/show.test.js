import test, { after, before } from "node:test"
import assert from "node:assert/strict"
import { database } from "../database.js"
import { defaultPlan, rank, templates, upgradePlan } from "../games.js"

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
  const room = await db.rpc(host, {
    room: "",
    action: "create",
    data: { ...defaultPlan, playerCount: null, minBid: 0, maxBid: 99999, freeChip: true, games: [game].flat() },
  })
  const read = async (id = host, tv = false, known_revision = null) => {
    const state = await db.rpc(id, { room, tv, known_revision })
    if (state?.mediaKey && !tv) {
      const media = await db.rpc(id, { room, resource: "media", media_key: state.mediaKey })
      if (state.host && state.stage === "lobby") state.plan = media.plan
      if (state.game) Object.assign(state.game, { image: media.image, questionImage: media.questionImage, answerImage: media.answerImage })
    }
    return state
  }
  async function doAction(action, detail = {}, actor = host) {
    const { num, stage, questionNo, attempt, revision } = await read()
    return db.rpc(actor, { room, action, data: { num, stage, questionNo, attempt, revision, ...detail } })
  }
  for (const [i, name] of names.entries()) await doAction("join", { name }, ids[i])
  async function bid(values) {
    await doAction("next")
    await doAction("bet")
    for (const [i, value] of values.entries()) await doAction("bid", { value }, ids[i])
  }
  async function playTeams(values) {
    await bid(values)
    await doAction("close")
    const sides = Object.fromEntries((await read()).players.map((p) => [p.id, p.side]))
    await doAction("play", { sides })
  }
  return { host, ids, read, doAction, bid, playTeams }
}

test("Room roles, hidden bids and validation", async () => {
  const { host, read, doAction, ids, bid } = await setup({ ...templates.quiz, mode: "teams" })
  assert.equal(await read(crypto.randomUUID()), null)
  assert.equal((await read(host, true)).plan, null)
  const { revision } = await read()
  assert.deepEqual(await read(host, false, revision), { revision })
  await assert.rejects(doAction("join", { name: "lEA" }, crypto.randomUUID()), /vergeben/)
  await assert.rejects(doAction("next", {}, ids[1]), /Spielleitung/)
  await bid([17])
  assert.equal((await read(host, false, revision)).stage, "bet")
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
    await room.doAction("next")
    await assert.rejects(room.doAction("bet"))
    await assert.rejects(room.doAction("bid", { value: 5 }, room.ids[0]))
    await room.doAction("play")
    assert.equal((await room.read(room.ids[0])).game.answer, undefined)
    await assert.rejects(room.doAction("answer", { value: 1 }, room.ids[0]), /Start/)
  }
  await new Promise((resolve) => setTimeout(resolve, 5050))
  for (const [room, answers, expected] of [
    [quiz, [0, 1, 1], ["Tom"]],
    [estimate, [40080, 40070, 40500], ["Lea", "Tom"]],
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
    assert.ok(result.players.every((p) => p.ms >= 0 && p.chips === 100 && p.bid === null))
    assert.ok(result.players.every((p) => p.gained === (p.won ? 20 : 0)))
    assert.ok(result.game.answer !== undefined)
  }
})

test("Free chip pays once and undo never creates chips", async () => {
  const { doAction, read, playTeams, ids } = await setup([templates.manual, templates.manual])
  await playTeams([100, 99])
  await doAction("score", { winner: "B" })
  await doAction("standings")
  await doAction("next")
  await doAction("bet")
  await assert.rejects(doAction("bid", { value: 2 }, ids[0]), /ungültig/)
  await doAction("bid", { value: 1 }, ids[0])
  await doAction("bid", { value: 0 }, ids[1])
  await doAction("close")
  const sides = Object.fromEntries((await read()).players.map((p) => [p.id, p.side]))
  await doAction("play", { sides })
  const lea = async () => (await read(ids[0])).players.find((p) => p.mine)
  await doAction("score", { winner: "A" })
  assert.equal((await lea()).chips, 0)
  assert.equal((await lea()).points, 3)
  await doAction("undo")
  assert.equal((await lea()).chips, 0)
  assert.equal((await lea()).points, 0)
})

test("Tiered manual results, custom podium and validation", async () => {
  const { doAction, read, host } = await setup({ ...templates.manual, mode: "all", prize: 40, tiered: true })
  const { plan, players } = await read()
  plan.prizes[0] = { title: "Pokal", image: "assets/show.webp" }
  await doAction("configure", { plan })
  const invalid = (game) => doAction("configure", { plan: { ...plan, games: [game] } })
  await assert.rejects(invalid({ ...plan.games[0], prize: -5 }))
  await assert.rejects(invalid({ ...templates.buzzer, questions: [] }))
  await assert.rejects(
    invalid({ ...templates.quiz, questions: [...templates.quiz.questions, { question: "Leer" }] }),
  )
  await doAction("next")
  await doAction("play")
  const places = Object.fromEntries(players.map((p, i) => [p.id, i + 1]))
  await doAction("score", { places })
  assert.deepEqual(
    (await read()).players.map((p) => p.points),
    [40, 20, 10],
  )
  await doAction("undo")
  assert.ok((await read()).players.every((p) => p.points === 0 && p.chips === 100))
  await doAction("score", { places })
  await doAction("standings")
  await doAction("finish")
  assert.deepEqual((await read(host, true)).prizes, plan.prizes)
})

test("Existing saved plans can be reused", async () => {
  const { questions, ...old } = templates.quiz
  delete old.prize
  const plan = upgradePlan({ games: [{ ...old, ...questions[0] }] })
  assert.equal(plan.games[0].prize, 20)
  assert.deepEqual(plan.games[0].questions, questions)
  await setup(plan.games[0])
})

const waitForStart = async (...rooms) => {
  const snapshots = await Promise.all(rooms.map((room) => room.read()))
  await new Promise((resolve) => setTimeout(resolve, Math.max(...snapshots.map((s) => s.start - s.now)) + 50))
}
test("Multi-question team scoring, simultaneous buzzers, re-opening, tiers and stale events", async () => {
  const names = ["Anna", "Bert", "Cora", "Dino"]
  const team = { mode: "teams", size: 2, tiered: true }
  const quiz = await setup(
    {
      ...templates.quiz,
      ...team,
      questions: [
        ...templates.quiz.questions,
        { question: "Frage zwei", answer: 2, options: ["A", "B", "C", "D"], image: "assets/show.webp" },
      ],
    },
    names,
  )
  const estimate = await setup({ ...templates.estimate, ...team }, names)
  const buzzer = await setup(
    {
      ...templates.buzzer,
      ...team,
      questions: [...templates.buzzer.questions, { question: "Zweite Frage", answer: "Berlin" }],
    },
    names,
  )
  const single = await setup({ ...templates.quiz, tiered: true, prize: 40 }, names)
  for (const room of [quiz, estimate, buzzer]) await room.playTeams([20, 15, 10, 5])
  await single.doAction("next")
  await single.doAction("play")
  assert.equal((await quiz.read(quiz.host, true)).game.questions, undefined)
  assert.equal((await buzzer.read(buzzer.ids[0])).game.answer, undefined)
  await assert.rejects(buzzer.doAction("buzz", {}, buzzer.ids[0]), /Start/)
  await waitForStart(quiz, estimate, buzzer, single)
  for (const [room, answers] of [
    [estimate, [41000, 40076, 40075, 40078]],
    [quiz, [0, 1, 1, 1]],
    [single, [1, 1, 1, 3]],
  ]) {
    for (const [i, value] of answers.entries()) await room.doAction("answer", { value }, room.ids[i])
    await room.doAction("score")
  }
  const scores = async (room) =>
    (await room.read()).players.sort((a, b) => a.name.localeCompare(b.name)).map((p) => p.gained)
  assert.deepEqual(await scores(estimate), [41, 16, 21, 6])
  assert.deepEqual(await scores(single), [40, 20, 10, 0])
  assert.equal((await quiz.read()).stage, "review")
  assert.ok((await quiz.read()).players.every((p) => p.chips === 100 && p.gained === 0 && p.hits === 1))
  const { doAction, read, ids } = buzzer
  const attempts = await Promise.allSettled(ids.slice(0, 2).map((id) => doAction("buzz", {}, id)))
  assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1)
  const winner = (await read()).buzzerId
  const first = attempts.findIndex((a) => a.status === "fulfilled")
  await assert.rejects(doAction("judge", { id: winner, correct: true }, ids[first]), /Spielleitung/)
  await assert.rejects(doAction("score"), /bewerte/)
  await doAction("judge", { id: winner, correct: false })
  await assert.rejects(doAction("buzz", {}, ids[first + 2]), /Team/)
  await assert.rejects(doAction("buzz", { attempt: 0 }, ids[1 - first]), /schneller/)
  await doAction("buzz", {}, ids[1 - first])
  await assert.rejects(doAction("judge", { id: winner, correct: true }))
  await doAction("judge", { id: (await read()).buzzerId, correct: true })
  for (const room of [quiz, buzzer]) {
    await room.doAction("nextQuestion")
    const snapshot = await room.read(room.ids[0])
    assert.equal(snapshot.questionNo, 2)
    assert.ok(snapshot.players.every((p) => !p.answered && p.side))
    await assert.rejects(room.doAction("answer", { questionNo: 1, value: 0 }, room.ids[0]), /Frage/)
  }
  assert.equal((await quiz.read()).game.questionImage, "assets/show.webp")
  await waitForStart(quiz, buzzer)
  await quiz.doAction("answer", { value: 2 }, quiz.ids[2])
  await quiz.doAction("score")
  assert.deepEqual(await scores(quiz), [41, 16, 21, 6])
  assert.deepEqual((await quiz.read()).players.map((p) => p.chips).sort(), [80, 85, 90, 95])
  for (const id of ids.slice(0, 2)) {
    await doAction("buzz", {}, id)
    await doAction("judge", { id: (await read()).buzzerId, correct: false })
  }
  assert.equal((await read()).stage, "result")
  assert.deepEqual(await scores(buzzer), first === 0 ? [0, 31, 0, 11] : [41, 0, 21, 0])
})

test("Estimates use one rank per side and question across different scales", async () => {
  const { doAction, read, ids } = await setup({
    ...templates.estimate,
    tiered: true,
    prize: 40,
    questions: [
      { question: "Kilometer?", answer: 10000 },
      { question: "Sekunden?", answer: 1 },
    ],
  })
  await doAction("next")
  await doAction("play")
  for (const [q, answers] of [
    [1, [10000, 11000, 12000]],
    [2, [1.1, 1, 1.5]],
  ]) {
    if (q === 2) await doAction("nextQuestion")
    await waitForStart({ read })
    for (const [i, value] of answers.entries()) await doAction("answer", { value }, ids[i])
    await doAction("score")
  }
  assert.deepEqual(
    (await read()).players.map((p) => [p.metric, p.place, p.points]),
    [
      [3, 1, 40],
      [3, 1, 40],
      [6, 3, 10],
    ],
  )
})

const audioRef = { id: "00000000-0000-4000-8000-000000000001", kind: "audio", name: "party.mp3", size: 1024 }
const videoRef = { id: "00000000-0000-4000-8000-000000000002", kind: "video", name: "clip.mp4", size: 2048 }

test("Local media descriptors stay on host views; files and URLs cannot enter the plan", async () => {
  const { host, read, doAction, ids } = await setup({ ...templates.manual, mode: "all", video: videoRef })
  const plan = (await read()).plan
  plan.games[0] = { ...plan.games[0], music: "custom", audio: audioRef }
  await doAction("configure", { plan })
  assert.equal((await read()).soundtracks, null)
  assert.equal((await read(host, true)).soundtracks, null)
  assert.equal((await read(ids[0])).soundtracks, null)
  await assert.rejects(doAction("configure", { plan: { ...plan, soundtracks: {} } }), /pro Spiel/)
  for (const audio of ["https://youtu.be/cCIK56XIrO4", { ...audioRef, blob: "bytes" }, ""]) {
    await assert.rejects(doAction("configure", { plan: { ...plan, games: [{ ...plan.games[0], audio }] } }), /Medien/)
  }
  await assert.rejects(doAction("configure", { plan: { ...plan, games: [{ ...plan.games[0], music: "default" }] } }), /Medien/)
  await assert.rejects(doAction("configure", { plan: { ...plan, games: [{ ...plan.games[0], video: { ...videoRef, size: 300 * 1024 ** 2 } }] } }), /Medien/)
  await assert.rejects(doAction("configure", { plan }, ids[0]), /Spielleitung/)
  await doAction("next")
  assert.deepEqual((await read()).game.video, videoRef)
  assert.deepEqual((await read()).game.audio, audioRef)
  assert.equal((await read(ids[0])).game.audio, undefined)
  assert.equal((await read(ids[0])).game.video, undefined)
  assert.equal((await read(ids[0])).game.hasVideo, true)
})

test("Plan and question images are fetched once by stable keys instead of repeated answer snapshots", async () => {
  const image = "data:image/jpeg;base64," + "A".repeat(150000)
  const { host, read, doAction, ids } = await setup({ ...templates.estimate, questions: [{ question: "Wie viel?", answer: 42, image }] })
  const lobby = await read()
  const raw = await db.rpc(host, { room: lobby.code })
  assert.equal(raw.plan, null)
  assert.ok(JSON.stringify(raw).length < 8000)
  await doAction("add", { name: "Ohne Handy" })
  assert.equal((await read()).mediaKey, lobby.mediaKey)
  await doAction("next")
  const intro = await read()
  const before = await db.rpc(ids[0], { room: intro.code, resource: "media", media_key: intro.mediaKey })
  assert.equal(before.questionImage, null)
  assert.equal(before.plan, null)
  await assert.rejects(db.rpc(crypto.randomUUID(), { room: intro.code, resource: "media", media_key: intro.mediaKey }), /Zugriff/)
  await doAction("play")
  await waitForStart({ read })
  const live = await read()
  const media = await db.rpc(ids[0], { room: live.code, resource: "media", media_key: live.mediaKey })
  assert.equal(media.questionImage, image)
  assert.equal(await db.rpc(host, { room: live.code, resource: "media", media_key: intro.mediaKey }), null)
  await doAction("answer", { value: 42 }, ids[0])
  const answer = await db.rpc(host, { room: live.code })
  assert.equal(answer.mediaKey, live.mediaKey)
  assert.equal(answer.game.questionImage, undefined)
  assert.equal(answer.game.answer, undefined)
  assert.ok(JSON.stringify(answer).length < 8000)
})

test("Two video rounds can be scored manually and advance only through the host", async () => {
  const { read, doAction, ids } = await setup([
    { ...templates.manual, mode: "all", video: videoRef },
    { ...templates.manual, mode: "all", video: { ...videoRef, id: crypto.randomUUID(), name: "clip2.mp4" } },
  ])
  await doAction("next")
  await doAction("play")
  const first = await read()
  await doAction("score", { winners: [first.players.find((p) => p.name === "Lea").id] })
  assert.equal((await read()).stage, "result")
  await assert.rejects(doAction("next", {}, ids[0]), /Spielleitung/)
  await doAction("standings")
  await doAction("next")
  await doAction("play")
  const second = await read()
  assert.equal(second.num, 2)
  await doAction("score", { winners: [second.players.find((p) => p.name === "Tom").id] })
  assert.deepEqual((await read()).players.map((p) => p.points), [20, 20, 0])
})

test("Twenty-player answer traffic stays small with an inline question image", async (t) => {
  const names = Array.from({ length: 20 }, (_, i) => "Person " + (i + 1))
  const image = "data:image/jpeg;base64," + "A".repeat(150000)
  const { host, read, doAction, ids } = await setup({ ...templates.estimate, questions: [{ question: "Zahl?", answer: 42, image }] }, names)
  await doAction("next")
  await doAction("play")
  await waitForStart({ read })
  const live = await read()
  let statusBytes = 0
  for (const [i, id] of ids.entries()) {
    await doAction("answer", { value: i }, id)
    for (const viewer of ids) {
      const snapshot = await db.rpc(viewer, { room: live.code })
      assert.equal(snapshot.mediaKey, live.mediaKey)
      assert.equal(snapshot.game.questionImage, undefined)
      assert.equal(snapshot.soundtracks, null)
      statusBytes += Buffer.byteLength(JSON.stringify(snapshot))
    }
  }
  const heartbeat = await db.rpc(host, { room: live.code })
  const unchanged = await db.rpc(host, { room: live.code, known_revision: heartbeat.revision })
  assert.deepEqual(unchanged, { revision: heartbeat.revision })
  assert.ok(statusBytes < 6 * 1024 ** 2)
  t.diagnostic(`400 changed JSON snapshots for 20 players: ${statusBytes} bytes; question image fetched separately once per device.`)
})

test("Answer images stay private until each reveal, then use a new cache key", async () => {
  const firstAnswer = "data:image/jpeg;base64," + "A".repeat(80000)
  const secondAnswer = "assets/show.webp"
  const { host, read, doAction, ids } = await setup({
    ...templates.estimate,
    questions: [
      { question: "Erste Frage", answer: 42, image: "assets/wreath.webp", answerImage: firstAnswer },
      { question: "Zweite Frage", answer: 7, answerImage: secondAnswer },
    ],
  })
  const room = (await read()).code
  const mediaFor = async (id, state) => db.rpc(id, { room, resource: "media", media_key: state.mediaKey })
  await doAction("next")
  assert.equal((await mediaFor(ids[0], await read())).answerImage, null)
  await doAction("play")
  const live = await read()
  for (const id of [host, ...ids]) {
    assert.equal((await mediaFor(id, live)).answerImage, null)
    const raw = await db.rpc(id, { room })
    assert.equal(raw.game.answerImage, undefined)
    assert.ok(!JSON.stringify(raw).includes(firstAnswer))
  }
  await waitForStart({ read })
  await doAction("score")
  const review = await read()
  assert.equal(review.stage, "review")
  assert.notEqual(review.mediaKey, live.mediaKey)
  assert.equal(review.game.answerImage, firstAnswer)
  assert.equal((await mediaFor(ids[0], review)).answerImage, firstAnswer)
  assert.equal(await db.rpc(ids[0], { room, resource: "media", media_key: live.mediaKey }), null)
  await doAction("nextQuestion")
  const second = await read()
  assert.equal(second.game.answerImage, null)
  assert.notEqual(second.mediaKey, review.mediaKey)
  assert.equal((await mediaFor(ids[0], second)).answerImage, null)
  await waitForStart({ read })
  await doAction("score")
  const result = await read()
  assert.equal(result.stage, "result")
  assert.equal(result.game.answerImage, secondAnswer)
  const raw = await db.rpc(ids[0], { room })
  assert.equal(raw.game.answerImage, undefined)
  assert.equal((await mediaFor(ids[0], result)).answerImage, secondAnswer)
})

test("Answer image validation accepts normal links and rejects malformed or oversized data", async () => {
  const { read, doAction } = await setup(templates.quiz)
  const plan = (await read()).plan
  const configure = (answerImage) => doAction("configure", {
    plan: { ...plan, games: [{ ...plan.games[0], questions: [{ ...plan.games[0].questions[0], answerImage }] }] },
  })
  for (const image of ["", "https://example.com/solution.jpg", "./assets/show.webp", "data:image/jpeg;base64,YQ=="]) await configure(image)
  for (const image of [null, 42, {}, "javascript:alert(1)", "data:image/jpeg;base64," + "A".repeat(180000)])
    await assert.rejects(configure(image), /Antwortbild/)
})

test("Admin winner corrections and completed-game replays work for every game type and mode", async () => {
  const rooms = []
  for (const type of ["manual", "quiz", "estimate", "buzzer"]) {
    for (const mode of ["all", "teams"]) {
      const room = await setup({ ...templates[type], mode, size: 1, tiered: true })
      if (mode === "all") {
        await room.doAction("next")
        await room.doAction("play")
      } else await room.playTeams([20, 10, 5])
      rooms.push(room)
    }
  }
  await waitForStart(...rooms)
  for (const room of rooms) {
    const { read, doAction, ids } = room
    const live = await read()
    const all = live.game.mode === "all"
    if (!all && live.game.type === "estimate") {
      await doAction("answer", { value: 40075 }, ids[0])
      await doAction("answer", { value: 40075 }, ids[1])
    }
    await doAction("score", { winner: "A", places: { [live.players[0].id]: "1" } })
    const original = await read()
    if (!all && live.game.type === "estimate") {
      assert.equal(original.players.filter((p) => p.won).length, 2)
      await doAction("correctResult", { winner: "tie" })
      const unchanged = await read()
      const balances = (s) => s.players.map((p) => [p.id, p.points, p.chips]).sort()
      assert.deepEqual(balances(unchanged), balances(original))
    }
    const target = original.players.find((p) => all ? p.name === "Kai" : p.side === "B")
    const correction = { winner: "B", places: { [target.id]: "1" } }
    await assert.rejects(doAction("correctResult", correction, ids[0]), /Spielleitung/)
    await assert.rejects(doAction("restart", {}, ids[0]), /Spielleitung/)
    await assert.rejects(doAction("correctResult", { ...correction, revision: original.revision - 1 }), /geändert/)
    await doAction("correctResult", correction)
    const corrected = await read()
    assert.equal(corrected.stage, "result")
    assert.equal(corrected.players.find((p) => p.id === target.id).place, 1)
    assert.equal(corrected.players.find((p) => p.id === target.id).points, all ? 20 : 21)
    const balances = (s) => s.players.map((p) => [p.id, p.points, p.chips]).sort()
    await doAction("correctResult", correction)
    assert.deepEqual(balances(await read()), balances(corrected))
    // Replaying is supported both on the result page and on the subsequent standings.
    if (all) await doAction("standings")
    await doAction("restart")
    const replay = await read()
    assert.equal(replay.stage, "intro")
    assert.equal(replay.num, 1)
    assert.equal(replay.questionNo, 1)
    assert.equal(replay.buzzerId, null)
    assert.equal(replay.start, null)
    assert.ok(replay.players.every((p) => p.points === 0 && p.chips === 100 && !p.side && !p.answered && !p.submitted && !p.gained && !p.hits))
    await assert.rejects(doAction("correctResult", correction))
    await assert.rejects(doAction("restart"))
  }
})

test("Corrections and replay preserve previous games, actual chip refunds and no-winner results", async () => {
  const { read, doAction, playTeams, ids } = await setup([templates.manual, templates.manual])
  await playTeams([100, 99])
  await doAction("score", { winner: "A" })
  await doAction("standings")
  const before = await read()
  await doAction("next")
  await doAction("bet")
  await doAction("bid", { value: 1 }, ids[0])
  await doAction("bid", { value: 1 }, ids[1])
  await doAction("close")
  const sides = Object.fromEntries((await read()).players.map((p) => [p.id, p.side]))
  await doAction("play", { sides })
  await doAction("score", { winner: "A" })
  await doAction("correctResult", { winner: "B" })
  await doAction("correctResult", { winner: "" })
  assert.ok((await read()).players.every((p) => !p.won && !p.gained))
  await doAction("restart")
  assert.equal((await read()).num, 2)
  const balances = (s) => s.players.map((p) => [p.id, p.points, p.chips]).sort()
  assert.deepEqual(balances(await read()), balances(before))
})
