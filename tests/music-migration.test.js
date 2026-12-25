import test from "node:test"
import assert from "node:assert/strict"
import { PGlite } from "@electric-sql/pglite"
import { readFile } from "node:fs/promises"

test("Retiring default music preserves assigned files, game order, images and scores", async () => {
  const db = new PGlite()
  try {
    // Minimal pre-migration table. The replaced validator uses the already-installed media helper.
    await db.exec(`
      create schema spielabend;
      create table spielabend.shows(code text primary key,config jsonb,revision bigint,points integer);
      create function spielabend.check_media(jsonb,text) returns boolean language sql as $$select true$$;
    `)
    const audio = { kind: "audio", id: "00000000-0000-4000-8000-000000000001", name: "own.mp3", size: 1024 }
    const games = [
      { title: "First", music: "default", image: "assets/show.webp" },
      { title: "Second", music: "custom", audio, questions: [{ answerImage: "assets/wreath.webp" }] },
      { title: "Third" },
    ]
    await db.query("insert into spielabend.shows values($1,$2,7,42)", ["ROOM", JSON.stringify({ title: "Custom show", soundtracks: { intro: audio, game: audio }, games })])
    const migration = await readFile(new URL("../supabase/migrations/20261225140120_per_game_music_only.sql", import.meta.url), "utf8")
    await db.exec(migration)
    const { rows } = await db.query("select * from spielabend.shows")
    assert.equal(rows[0].config.soundtracks, undefined)
    assert.deepEqual(rows[0].config.games.map((g) => g.title), ["First", "Second", "Third"])
    assert.deepEqual(rows[0].config.games.map((g) => g.music), ["off", "custom", "off"])
    assert.deepEqual(rows[0].config.games[1].audio, audio)
    assert.equal(rows[0].config.games[1].questions[0].answerImage, "assets/wreath.webp")
    assert.equal(rows[0].config.games[0].image, "assets/show.webp")
    assert.equal(rows[0].points, 42)
    assert.equal(rows[0].revision, 8)
    await db.exec(migration)
    assert.equal((await db.query("select revision from spielabend.shows")).rows[0].revision, 8)
  } finally { await db.close() }
})
