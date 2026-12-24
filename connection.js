import { supabaseUrl, supabasePublishableKey } from "./online-config.js"
const lan = document.documentElement.hasAttribute("data-lan")
let client, pending
async function connect() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm")
  const supabase = createClient(supabaseUrl, supabasePublishableKey)
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  if (!data.session) {
    const login = await supabase.auth.signInAnonymously()
    if (login.error) throw new Error("Anonyme Anmeldung fehlgeschlagen. Prüfe die Supabase-Einstellungen.")
  }
  client = supabase
}
export async function rpc(payload) {
  try {
    if (lan) {
      const response = await fetch("./rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      })
      const value = await response.json()
      if (!response.ok) throw new Error(value.error || "Server nicht erreichbar.")
      return value
    }
    if (!client) await (pending ??= connect().finally(() => (pending = null)))
    const { data, error } = await client
      .rpc(payload.resource === "media" ? "show_media" : payload.action ? "show_action" : "show_state",
        payload.resource === "media" ? { room: payload.room, media_key: payload.media_key } : payload)
      .abortSignal(AbortSignal.timeout(15000))
    if (error) {
      if (error.code === "P0001") throw new Error(error.message)
      if (error.code === "PGRST202" || error.code === "42501")
        throw new Error(
          "Die Gameshow ist in Supabase noch nicht eingerichtet. Bitte die Show-Migration ausführen.",
        )
      throw new Error("Der Spielraum ist gerade nicht erreichbar.")
    }
    return data
  } catch (e) {
    if (e instanceof TypeError || e.name === "TimeoutError")
      throw new Error("Verbindung fehlgeschlagen. Prüfe dein Netzwerk und versuche es erneut.")
    throw e
  }
}
export function watch(room, refresh) {
  if (lan) {
    const events = new EventSource("./events?room=" + room)
    events.onmessage = refresh
  } else {
    client
      .channel("show-" + room)
      .on("broadcast", { event: "changed" }, refresh)
      .subscribe()
  }
  // Recover from dropped events and backgrounded phones.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh()
  })
  setInterval(() => {
    if (!document.hidden) refresh()
  }, 3500)
}
