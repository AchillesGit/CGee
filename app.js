import {
  joinLink,
  icon,
  button,
  heading,
  emblem,
  ornament,
  field,
  numberField,
  nextSubmit,
  playerBadge,
  esc,
  progress,
  activePlayers,
  controls,
  content,
  manualChoices,
  waveAngle,
} from "./views.js"
import { rpc, watch } from "./connection.js"
import { defaultPlan, renewPlan, upgradePlan } from "./games.js"
import { modal, editGame, readGame, editShow, readShow } from "./editor.js"
import { SoundtrackPlayer, AdminVideoPlayer } from "./soundtracks.js"
const music = new SoundtrackPlayer(document.querySelector("#music"))
const videos = new AdminVideoPlayer(document.querySelector("#video-stage"))
for (const event of ["playing", "pause", "ended", "emptied", "volumechange"]) {
  videos.element.addEventListener(event, () => music.setDucked(
    !videos.element.paused && !videos.element.ended && !videos.element.muted && videos.element.volume > 0,
  ))
}
let mediaCache
const $ = (s) => document.querySelector(s)
const main = $("main"),
  dialog = $("#editor"),
  notice = $("#notice")
const url = new URL(location.href)
const invited = (url.searchParams.get("raum") || "").toUpperCase()
const tv = false
const validCode = (s) => /^[A-F0-9]{8}$/.test(s)
let state,
  busy = false,
  subscribed = false,
  offset = 0,
  countdown,
  toast,
  sound = false
function message(text, auto = false) {
  clearTimeout(toast)
  notice.textContent = text
  notice.hidden = !text
  if (auto) toast = setTimeout(() => message(""), 3200)
}
const rules = $("#rules")
$("#guide").insertAdjacentHTML("afterbegin", icon("book"))
$("#guide").onclick = () => rules.showModal()
$("#rules .icon").innerHTML = icon("close")
rules.querySelectorAll("button").forEach((btn) => (btn.onclick = () => rules.close()))
$("#sound").innerHTML = icon("mute")
function setSound(value) {
  sound = value
  music.enable(sound)
  videos.enable(sound)
  $("#sound").innerHTML = icon(sound ? "sound" : "mute")
  $("#sound").title = sound ? "Ton stummschalten" : "Ton einschalten"
  $("#sound").setAttribute("aria-label", $("#sound").title)
  $("#sound").setAttribute("aria-pressed", String(sound))
}
$("#sound").onclick = () => setSound(!sound)
videos.onSoundChange = setSound
music.onSoundChange = setSound
music.onError = () => message("Ton konnte nicht starten. Bitte oben erneut einschalten.", true)
$("#full").innerHTML = icon("full")
$("#full").hidden = !document.fullscreenEnabled
$("#full").onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.onfullscreenchange = () => {
  $("#full").innerHTML = icon(document.fullscreenElement ? "shrink" : "full")
  $("#full").title = document.fullscreenElement ? "Vollbild verlassen" : "Vollbild"
  $("#full").setAttribute("aria-label", $("#full").title)
}
// The viewer lives outside main, so incoming answers never close an enlarged image.
const viewer = $("#viewer"),
  viewerBox = viewer.querySelector("div")
viewer.querySelector("button").innerHTML = icon("close")
function zoom(img) {
  viewer.querySelector("img").src = img.src
  viewer.querySelector("img").alt = img.alt
  viewer.showModal()
  viewerBox.requestFullscreen?.()
    .then(() => { if (!viewer.open) return document.exitFullscreen() })
    .catch(() => {}) // The dialog already covers the window.
}
viewer.onclick = () => viewer.close()
viewer.onclose = () => {
  if (document.fullscreenElement === viewerBox) document.exitFullscreen()
}
document.addEventListener("fullscreenchange", () => {
  if (viewer.open && document.fullscreenElement !== viewerBox) viewer.close()
})
main.addEventListener("click", (event) => {
  // Also works while another request is running.
  const img = event.target.closest(".cover")?.querySelector("img")
  if (img) zoom(img)
})
function landing() {
  music.update(null)
  videos.update(null)
  $("#sound").hidden = true
  const last = localStorage.getItem("last-show")
  document.body.classList.add("home")
  main.innerHTML = `
    <section class="welcome">
      ${emblem}
      <h1>GeeLympiade</h1>
      <p class="kicker">Die Minispiel-Olympiade der Crocodile Gees</p>
    </section>
    <div class="entry">
      <form class="panel" id="join">
        ${heading("users", "Mitspielen")}
        <div class="pair">
          ${field("room", "Spielcode", validCode(invited) ? invited : "", 'maxlength="8" minlength="8" pattern="[a-fA-F0-9]{8}" placeholder="z. B. A1B2C3D4" spellcheck="false" autocapitalize="characters" required')}
          ${field("name", "Dein Name", "", 'maxlength="32" placeholder="z. B. Alex" autocomplete="nickname" required')}
        </div>
        <label>Rolle<select name="role"><option value="player">Spieler</option><option value="official">Zweite Spielleitung</option></select></label>
        ${nextSubmit("Beitreten")}
      </form>
      <section class="panel create">
        ${heading("host", "Spielleitung")}
        <p>Erstelle einen Raum, lade deine Freunde ein und führe durch die Show.</p>
        ${button("create", icon("plus") + "Raum erstellen", "secondary")}
      </section>
    </div>
    ${validCode(last) ? `<a class="resume" href="${joinLink(last)}">Zurück zu Raum ${last} ${icon("arrow")}</a>` : ornament}`
}
let reconnect = false,
  refreshing = false,
  again = false
async function refresh(room = state?.code) {
  if (!room) return
  if (refreshing) {
    again = true
    return
  }
  refreshing = true
  try {
    do {
      again = false
      const start = Date.now()
      const snapshot = await rpc({ room, tv, known_revision: state?.revision ?? null })
      if (reconnect) {
        message("")
        reconnect = false
      }
      if (!snapshot) {
        if (state) {
          location.replace("./")
          return
        }
        landing()
        return
      }
      if (state?.revision === snapshot.revision) continue
      offset = snapshot.now - (Date.now() + start) / 2
      const changed =
        state?.stage !== snapshot.stage ||
        state?.num !== snapshot.num ||
        state?.questionNo !== snapshot.questionNo
      if (snapshot.mediaKey && !snapshot.official) {
        if (mediaCache?.key !== snapshot.mediaKey) {
          mediaCache = await rpc({ resource: "media", room, media_key: snapshot.mediaKey })
          if (!mediaCache) { again = true; continue }
        }
        if (snapshot.stage === "lobby") {
          snapshot.image = mediaCache.image
          if (snapshot.host) snapshot.plan = mediaCache.plan
        }
        if (snapshot.game) {
          snapshot.game.image = mediaCache.image
          snapshot.game.questionImage = mediaCache.questionImage
          snapshot.game.answerImage = mediaCache.answerImage
        }
      }
      const wasAnswering = state?.players.some((p) => p.mine && p.side && !p.answered)
      state = snapshot
      music.update(state)
      videos.update(state)
      $("#sound").hidden = !state.host
      // An incoming answer must not replace a button under another player's finger.
      if (
        !changed &&
        state.stage === "live" &&
        ["quiz", "estimate"].includes(state.game.type) &&
        wasAnswering &&
        state.players.some((p) => p.mine && p.side && !p.answered)
      ) {
        const active = activePlayers(state)
        $(".progress").outerHTML = progress(
          active.filter((p) => p.answered).length,
          active.length,
          "Antworten",
        )
        continue
      }
      if (!subscribed) {
        subscribed = true
        history.replaceState(null, "", joinLink(room, tv))
        if (!tv) localStorage.setItem("last-show", room)
        watch(room, () => refresh())
      }
      render(changed)
    } while (again)
  } catch (e) {
    if (!state) landing()
    else reconnect = true
    message(e.message + (state ? " Erneuter Versuch läuft." : ""), !state)
  } finally {
    refreshing = false
  }
}
async function send(action, details = {}) {
  if (busy) return
  busy = true
  message("")
  main.setAttribute("aria-busy", "true")
  try {
    const room = details.room || state?.code || ""
    const data = state
      ? {
          ...details,
          stage: state.stage,
          num: state.num,
          questionNo: state.questionNo,
          attempt: state.attempt,
          revision: details.revision ?? state.revision,
        }
      : details
    const code = await rpc({ room, action, data })
    if (action === "configure") {
      try {
        localStorage.setItem("game-plan", JSON.stringify(details.plan))
      } catch {
        message(
          "Der Raum wurde gespeichert. Für eine lokale Plankopie reicht der Browserspeicher nicht.",
          true,
        )
      }
    }
    dialog.close()
    await refresh(code)
  } catch (e) {
    if (dialog.open) $("#form-error").textContent = e.message
    else message(e.message, true)
    if (state) await refresh()
  } finally {
    busy = false
    main.removeAttribute("aria-busy")
    sendPointer()
  }
}
function tick() {
  const remaining = Math.ceil((state.start - Date.now() - offset) / 1000)
  const counter = $("#countdown")
  if (!counter) return
  if (remaining > 0) {
    if (counter.textContent !== String(remaining)) {
      counter.textContent = remaining
    }
  } else {
    clearInterval(countdown)
    counter.hidden = true
    $("#question").hidden = false
  }
  const score = $("#score")
  if (score) score.hidden = remaining > 0
}
// Replacing a slider would drop it from under the player's finger.
let dragging = false,
  renderLater = false,
  queuedPointer = null
main.addEventListener("pointerdown", (event) => { if (event.target.id === "pointer") dragging = true })
for (const type of ["pointerup", "pointercancel"])
  document.addEventListener(type, () => setTimeout(() => {
    dragging = false
    if (renderLater) render(false)
  }))
main.addEventListener("input", (event) => {
  if (event.target.id === "pointer")
    $("#needle").setAttribute("transform", `rotate(${waveAngle(Number(event.target.value))} 200 205)`)
})
main.addEventListener("change", (event) => {
  if (event.target.id !== "pointer") return
  queuedPointer = { value: Number(event.target.value), turn: state.event.turn }
  sendPointer()
})
async function sendPointer() {
  if (busy || !queuedPointer) return
  const next = queuedPointer
  queuedPointer = null
  if (state.event?.turn === next.turn && state.event.phase === "guess") await send("wavePoint", next)
}
function render(changed) {
  if (changed) dragging = false
  renderLater = dragging
  if (dragging) return
  clearInterval(countdown)
  // Keep the current input and focus when another person submits.
  const inputs = [...main.querySelectorAll("input,select")]
  const key = (el) =>
    (el.form?.dataset.id || el.form?.id) +
    "-" +
    el.name +
    "-" +
    (["radio", "checkbox"].includes(el.type) ? el.value : "")
  const old = new Map(inputs.map((el) => [key(el), el]))
  const focus = document.activeElement
  const oldSelection = focus.type === "text" ? [focus.selectionStart, focus.selectionEnd] : null
  document.body.classList.remove("home")
  main.dataset.stage = state.stage
  main.innerHTML = controls(state) + content(state)
  if (!changed) {
    for (const el of main.querySelectorAll("input,select")) {
      const previous = old.get(key(el))
      if (!previous) continue
      if (el.type !== "range") el.value = previous.value
      el.checked = previous.checked
      if (previous === focus) {
        el.focus({ preventScroll: true })
        if (oldSelection) el.setSelectionRange(...oldSelection)
      }
    }
  } else {
    window.scrollTo(0, 0)
    if (viewer.open) viewer.close()
    if (dialog.open) dialog.close()
    if (rules.open) rules.close()
  }
  if ($("#countdown")) {
    countdown = setInterval(tick, 50)
    tick()
  }
  document.title = (state.title === "GeeLympiade" ? "" : state.title + " · ") + "GeeLympiade · " + state.code
}
function savePlan(plan) {
  return send("configure", { plan: upgradePlan(plan) })
}
async function copyLink(screen) {
  const link = joinLink(state.code, screen, true)
  try {
    await navigator.clipboard.writeText(link)
    message("Link kopiert.", true)
  } catch {
    window.prompt("Link zum Kopieren", link)
  }
}
function handleAction(event) {
  const btn = event.target.closest("button[data-act]")
  if (!btn || busy) return
  const { act, index, value, id } = btn.dataset
  const i = Number(index)
  const plan = structuredClone(state?.plan)
  const games = plan?.games
  const player = state?.players.find((p) => p.id === index)
  switch (act) {
    case "create": {
      const saved = localStorage.getItem("game-plan")
      if (
        saved &&
        confirm(
          "Den zuletzt gespeicherten Spielplan übernehmen? Mit Abbrechen startest du mit dem Standard-Spielplan.",
        )
      ) {
        return send("create", renewPlan(JSON.parse(saved)))
      }
      return send("create", defaultPlan)
    }
    case "manage": {
      dialog.innerHTML = `<div class="panel"><div class="bar"><h2>Spielplan bearbeiten</h2>${button("dismiss", "Schließen")}</div>${button("settings", "Show anpassen")}${button("new", "Spiel hinzufügen")}${plan.games.map((g, j) => `<p>${j + 1}. ${esc(g.title)} ${j >= (state.stage === "intro" ? state.num - 1 : state.num) ? button("edit", "Bearbeiten", "", `data-index="${j}"`) + button("delete", "Entfernen", "", `data-index="${j}"`) + (j > (state.stage === "intro" ? state.num - 1 : state.num) ? button("up", "Nach oben", "", `data-index="${j}"`) : "") : " · gespielt"}</p>`).join("")}</div>`
      dialog.showModal()
      return
    }
    case "scoreboard": {
      dialog.innerHTML = `<div class="panel"><div class="bar"><h2>Punktestand</h2>${button("dismiss", "Schließen")}</div>${state.players.map((p) => `<p>${playerBadge(p)} · <b>${p.points} Punkte</b> · ${p.chips} Chips${p.gained ? " · +" + p.gained + " zuletzt" : ""}${state.host && state.stage !== "lobby" ? button("adjust", "Korrigieren", "", `data-index="${p.id}"`) : ""}</p>`).join("")}</div>`
      dialog.showModal()
      return
    }
    case "laugh":
    case "undoLaugh":
      return send(act, { side: value })
    case "objectJudge":
      return send(act, { step: i, correct: value === "true" })
    case "waveClue":
      if (value === "true" && !confirm("Ziel jetzt auf diesem Bildschirm zeigen? Das ratende Team muss wegschauen.")) return
      return send(act, { turn: state.event.turn, show: value === "true" })
    case "waveLock":
      queuedPointer = null
      return send(act, { turn: state.event.turn, value: Number($("#pointer").value) })
    case "waveNext":
      return send(act, { turn: state.event.turn })
    case "zoom":
    case "add-scale":
    case "delete-scale":
    case "media-up":
    case "media-down":
    case "media-remove":
    case "add-question":
    case "delete-question":
    case "clear-image":
    case "clear-media":
    case "delete-media":
      return
    case "copy":
      return copyLink(false)
    case "remove":
      if (confirm(player.name + " entfernen?")) send("remove", { id: index })
      return
    case "settings":
      return editShow(plan)
    case "new":
    case "edit":
      return editGame(plan, act === "new" ? games.length : i)
    case "delete":
      if (!confirm(games[i].title + " entfernen?")) return
      games.splice(i, 1)
      return savePlan(plan)
    case "shuffle":
      for (let j = games.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1))
        ;[games[j], games[k]] = [games[k], games[j]]
      }
      return savePlan(plan)
    case "up":
    case "down": {
      const j = act === "up" ? i - 1 : i + 1
      ;[games[i], games[j]] = [games[j], games[i]]
      return savePlan(plan)
    }
    case "adjust":
      return modal(
        "Spielstand korrigieren",
        "adjust",
        `<input type="hidden" name="id" value="${index}">${playerBadge(player)}` +
          field("name", "Name", player.name, 'required maxlength="32"') +
          numberField("chips", "Chips", player.chips, 0, 99999) +
          numberField("points", "Punkte", player.points, 0, 999999999),
      )
    case "correctResult":
      return modal(
        "Gewinner ändern",
        "correct-result",
        `<input type="hidden" name="revision" value="${state.revision}"><p>Fallback für dieses Spiel. Die bisherige Wertung ist vorausgewählt. Speichern berechnet Punkte und Chips neu.</p>` + manualChoices(state, true),
      )
    case "buzz":
      return send("buzz", { id })
    case "answer":
      return send("answer", { value: Number(value), id })
    case "close":
      if (state.players.some((p) => !p.submitted) && !confirm("Fehlende Spieler aussetzen lassen?")) return
      break
    case "skip":
      if (!confirm("Spiel ohne Wertung überspringen?")) return
      break
    case "restart":
      if (!confirm("Dieses Spiel von vorne starten? Alle Gebote und Antworten dieses Spiels verfallen. Bereits verbuchte Punkte und verbrauchte Chips dieses Spiels werden zurückgesetzt.")) return
      break
    case "finish":
      if (state.num < state.count && !confirm("Show jetzt beenden und die Sieger küren?")) return
      break
  }
  send(act)
}
main.addEventListener("click", handleAction)
dialog.addEventListener("click", (event) => {
  if (event.target.closest("button[data-act]")?.dataset.act !== "dismiss") handleAction(event)
})
document.addEventListener("submit", (event) => {
  event.preventDefault()
  const form = event.target
  const fd = new FormData(form),
    data = Object.fromEntries(fd)
  const plan = structuredClone(state?.plan)
  switch (form.getAttribute("id")) {
    case "join":
      return send(data.role === "official" ? "joinOfficial" : "join", { room: data.room.toUpperCase(), name: data.name.trim() })
    case "resolve-podium":
      return send("resolvePodium", { places: data })
    case "resolve-tie":
      return send("resolveTie", data)
    case "tie-points":
      return send("tiePoints", { scores: data })
    case "settings":
      try { return savePlan({ ...plan, ...readShow(form) }) }
      catch (error) { $("#form-error").textContent = error.message; return }
    case "game-form": {
      let game
      try { game = readGame(form) }
      catch (error) { $("#form-error").textContent = error.message; return }
      plan.games[Number(data.index)] = game
      if (plan.games.length > 80) {
        $("#form-error").textContent = "Maximal 80 Spiele."
        return
      }
      return savePlan(plan)
    }
    case "play":
      return send("play", { sides: data })
    case "score":
      if (state.game.type === "buzzer") {
        if (state.buzzerId) {
          const verdict = event.submitter?.dataset.verdict
          if (!verdict) return
          return send("judge", { ...data, id: state.buzzerId, correct: verdict === "correct" })
        }
        if (!confirm("Frage ohne richtige Antwort beenden?")) return
      }
      if (
        ["quiz", "estimate"].includes(state.game.type) &&
        activePlayers(state).some((p) => !p.answered) &&
        !confirm("Es fehlen Antworten. Trotzdem auswerten?")
      )
        return
      return send("score", { ...data, winners: fd.getAll("winner"), places: data })
    case "correct-result":
      return send("correctResult", { ...data, winners: fd.getAll("winner"), places: data })
    case "adjust":
      return send("adjust", data)
    case "add":
      form.reset()
      return send("add", data)
    default:
      if (form.dataset.submit === "answer" && state.game.answerFormat === "duration") {
        const value = data.value.trim().replace(",", ".")
        const match = /^(\d+):([0-5]\d)$/.exec(value)
        const seconds = match ? Number(match[1]) * 60 + Number(match[2]) : /^\d+(\.\d+)?$/.test(value) ? Number(value) * 60 : NaN
        if (!Number.isFinite(seconds)) return message("Bitte Minuten:Sekunden (z. B. 3:45) oder Dezimalminuten eingeben.", true)
        return send("answer", { id: form.dataset.id, value: seconds })
      }
      return send(form.dataset.submit, { id: form.dataset.id, value: data.value })
  }
})
document.body.classList.toggle("tv", tv)
if (validCode(invited)) refresh(invited)
else landing()
