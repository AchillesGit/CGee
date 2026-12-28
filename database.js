import { PGlite } from "@electric-sql/pglite"
import { readFile } from "node:fs/promises"

// The LAN server and tests run the same PostgreSQL functions as Supabase.
export async function database(path) {
  const db = new PGlite(path)
  const { rows } = await db.query("select to_regclass('spielabend.shows') as installed")
  if (!rows[0].installed) {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select current_setting('show.uid')::uuid
      $$;
    `)
    await db.exec(
      await readFile(new URL("./supabase/migrations/20261216090000_show.sql", import.meta.url), "utf8"),
    )
  }
  const migration = await db.query(
    "select to_regprocedure('spielabend.settle(text,jsonb,integer)') as installed",
  )
  if (!migration.rows[0].installed) {
    await db.exec(
      await readFile(new URL("./supabase/migrations/20261220090000_rounds.sql", import.meta.url), "utf8"),
    )
  }
  await db.exec(await readFile(new URL("./supabase/migrations/20261222090000_geelympiade.sql", import.meta.url), "utf8"))
  await db.exec(await readFile(new URL("./supabase/migrations/20261224211231_local_admin_media.sql", import.meta.url), "utf8"))
  await db.exec(await readFile(new URL("./supabase/migrations/20261224213708_answer_images.sql", import.meta.url), "utf8"))
  await db.exec(await readFile(new URL("./supabase/migrations/20261225140120_per_game_music_only.sql", import.meta.url), "utf8"))
  await db.exec(await readFile(new URL("./supabase/migrations/20261226090000_admin_fallbacks.sql", import.meta.url), "utf8"))
  await db.exec(await readFile(new URL("./supabase/migrations/20261227090000_event.sql", import.meta.url), "utf8"))
  await db.exec(await readFile(new URL("./supabase/migrations/20261228090000_wavelength_videos.sql", import.meta.url), "utf8"))
  async function rpc(uid, { room, action, data = {}, tv = false, known_revision = null, resource, media_key = null }) {
    return db.transaction(async (tx) => {
      await tx.query("select set_config('show.uid', $1, true)", [uid])
      const { rows } = action
        ? await tx.query("select public.show_action($1,$2,$3) as result", [
            room,
            action,
            JSON.stringify(data),
          ])
        : resource === "media"
          ? await tx.query("select public.show_media($1,$2) as result", [room, media_key])
          : await tx.query("select public.show_state($1,$2,$3) as result", [room, tv, known_revision])
      return rows[0].result
    })
  }
  return { rpc, close: () => db.close() }
}
