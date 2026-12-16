import {
  esc,
  joinLink,
  icon,
  button,
  tool,
  heading,
  banner,
  field,
  numberField,
  nextSubmit,
  playerBadge,
  letters,
  labelType,
  progress,
  activePlayers,
  controls,
  content,
} from "./views.js"
import { rpc, watch } from "./connection.js"
import { templates, defaultPlan } from "./games.js"
const $ = (s) => document.querySelector(s)
const main = $("main"),
  dialog = $("#editor"),
  notice = $("#notice")
const url = new URL(location.href)
const invited = (url.searchParams.get("raum") || "").toUpperCase()
const tv = url.searchParams.has("tv")
const validCode = (s) => /^[A-F0-9]{8}$/.test(s)
let state,
  busy = false,
  subscribed = false,
  offset = 0,
  countdown,
  toast,
  sound
function message(text, auto = false) {
  clearTimeout(toast)
  notice.textContent = text
  notice.hidden = !text
  if (auto) toast = setTimeout(() => message(""), 3200)
}
function tone(high = false) {
  if (!sound) return
  const o = sound.createOscillator(),
    gain = sound.createGain()
  o.frequency.value = high ? 784 : 440
  gain.gain.setValueAtTime(0.09, sound.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + 0.36)
  o.connect(gain).connect(sound.destination)
  o.start()
  o.stop(sound.currentTime + 0.38)
}
$("#sound").innerHTML = icon("mute")
$("#sound").onclick = () => {
  if (sound) {
    sound.close()
    sound = null
  } else {
    sound = new AudioContext()
    tone(true)
  }
  $("#sound").innerHTML = icon(sound ? "sound" : "mute")
  $("#sound").title = sound ? "Ton ausschalten" : "Ton einschalten"
  $("#sound").setAttribute("aria-label", $("#sound").title)
}
$("#full").innerHTML = icon("full")
$("#full").hidden = !document.fullscreenEnabled
$("#full").onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.onfullscreenchange = () => {
  $("#full").innerHTML = icon(document.fullscreenElement ? "shrink" : "full")
}
function landing() {
  const last = localStorage.getItem("last-show")
  main.innerHTML =
    banner("Game Night", "Setze Chips, gewinne Minispiele und hol dir Platz 1.", "Die Minispiel-Show") +
    `
    <div class="entry">
      <form class="panel" id="join">
        ${heading("users", "Mitspielen")}
        <div class="pair">
          ${field("room", "Spielcode", validCode(invited) ? invited : "", 'maxlength="8" minlength="8" pattern="[a-fA-F0-9]{8}" placeholder="z. B. A1B2C3D4" spellcheck="false" autocapitalize="characters" required')}
          ${field("name", "Dein Name", "", 'maxlength="32" placeholder="z. B. Alex" autocomplete="nickname" required')}
        </div>
        ${nextSubmit("Beitreten")}
      </form>
      <section class="panel create">
        ${heading("host", "Spielleitung")}
        <p>Erstelle einen Raum, lade deine Freunde ein und steuere die Show.</p>
        ${button("create", icon("plus") + "Raum erstellen", "secondary")}
      </section>
    </div>
    ${validCode(last) ? `<a class="resume" href="${joinLink(last)}">Zurück zu Raum ${last} ${icon("arrow")}</a>` : ""}`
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
      const snapshot = await rpc({ room, tv })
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
      const changed = state?.stage !== snapshot.stage || state?.num !== snapshot.num
      const wasAnswering = state?.players.some((p) => p.mine && p.side && !p.answered)
      state = snapshot
      // An incoming answer must not replace a button under another player's finger.
      if (
        !changed &&
        state.stage === "live" &&
        state.game.type !== "manual" &&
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
    const data = state ? { ...details, stage: state.stage, num: state.num } : details
    const code = await rpc({ room, action, data })
    if (action === "configure") localStorage.setItem("game-plan", JSON.stringify(details.plan))
    dialog.close()
    await refresh(code)
  } catch (e) {
    if (dialog.open) $("#form-error").textContent = e.message
    else message(e.message, true)
    if (state) await refresh()
  } finally {
    busy = false
    main.removeAttribute("aria-busy")
  }
}
function tick() {
  const remaining = Math.ceil((state.start - Date.now() - offset) / 1000)
  const counter = $("#countdown")
  if (!counter) return
  if (remaining > 0) {
    if (counter.textContent !== String(remaining)) {
      counter.textContent = remaining
      tone()
    }
  } else {
    clearInterval(countdown)
    if (!counter.hidden && counter.textContent) tone(true)
    counter.hidden = true
    $("#question").hidden = false
  }
  const score = $("#score button")
  if (score) score.disabled = remaining > 0
}
function render(changed) {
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
  main.innerHTML = controls(state) + content(state)
  if (!changed) {
    for (const el of main.querySelectorAll("input,select")) {
      const previous = old.get(key(el))
      if (!previous) continue
      el.value = previous.value
      el.checked = previous.checked
      if (previous === focus) {
        el.focus({ preventScroll: true })
        if (oldSelection) el.setSelectionRange(...oldSelection)
      }
    }
  } else {
    window.scrollTo(0, 0)
    if (dialog.open) dialog.close()
    if (["result", "final", "intro"].includes(state.stage)) tone(true)
  }
  if ($("#countdown")) {
    countdown = setInterval(tick, 50)
    tick()
  }
  document.title = state.title + " · " + state.code
}
function modal(title, id, body) {
  dialog.innerHTML = `<form id="${id}">
    <div class="bar"><h2>${title}</h2>${tool("dismiss", "Schließen", "close", "")}</div>
    ${body}<p id="form-error" role="alert"></p>${nextSubmit("Speichern")}</form>`
  dialog.showModal()
}
const imageField = (value) =>
  field(
    "image",
    "Bild (optional)",
    value,
    'maxlength="500" pattern="(https://|([.]/)?assets/).*" placeholder="https://… oder assets/bild.webp"',
  )
function editGame(i) {
  const game = state.plan.games[i] || templates.manual
  const options = (set, pick) =>
    Object.entries(set)
      .map(([v, text]) => `<option value="${v}" ${v == pick ? "selected" : ""}>${text}</option>`)
      .join("")
  modal(
    i === state.count ? "Spiel hinzufügen" : "Spiel bearbeiten",
    "game-form",
    `
    <input type="hidden" name="index" value="${i}">
    <label>Spieltyp<select name="type">${options(labelType, game.type)}</select></label>
    <div id="game-fields"></div>`,
  )
  function fields(g) {
    $("#game-fields").innerHTML = `
      ${field("title", "Spielname", g.title, 'required maxlength="80"')}
      <label>Kurzregeln<textarea name="rules" rows="3" maxlength="1000">${esc(g.rules)}</textarea></label>
      ${imageField(g.image)}
      ${
        g.type === "manual"
          ? `<div class="pair"><label>Modus<select name="mode">${options({ teams: "Zwei Teams", solo: "Einer gegen alle", all: "Alle gegen alle" }, g.mode)}</select></label>
        ${numberField("size", "Personen je Team", g.size, 1, 20)}</div>`
          : `
        ${field("question", "Frage", g.question, 'required maxlength="500"')}
        ${
          g.type === "estimate"
            ? field(
                "answer",
                "Lösung",
                g.answer,
                'type="number" step="any" min="-1000000000000" max="1000000000000" required',
              )
            : `
          <div class="pair">${g.options.map((o, j) => field("option", letters[j], o, 'required maxlength="150"')).join("")}</div>
          <label>Richtige Antwort<select name="answer">${options(letters, g.answer)}</select></label>`
        }`
      }
      <div class="pair">${numberField("base", "Grundpunkte", g.base, 0, 999)}${numberField("factor", "Multiplikator", g.factor, 1, 100)}</div>
      <small>Sieg = Grundpunkte + Einsatz × Multiplikator. Nur aktive Spieler verbrauchen ihren Einsatz.</small>`
    const mode = $("[name=mode]")
    if (mode) {
      mode.onchange = () => {
        $("[name=size]").disabled = mode.value !== "teams"
      }
      mode.onchange()
    }
  }
  fields(game)
  $("[name=type]").onchange = (e) => fields(templates[e.target.value])
}
function savePlan(plan) {
  return send("configure", { plan })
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
document.addEventListener("click", (event) => {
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
          "Den zuletzt gespeicherten Spielplan übernehmen? Mit Abbrechen startest du mit den drei Beispielspielen.",
        )
      ) {
        return send("create", JSON.parse(saved))
      }
      return send("create", defaultPlan)
    }
    case "copy":
    case "copy-tv":
      return copyLink(act === "copy-tv")
    case "dismiss":
      return dialog.close()
    case "remove":
      if (confirm(player.name + " entfernen?")) send("remove", { id: index })
      return
    case "settings":
      return modal(
        "Show anpassen",
        "settings",
        field("title", "Showtitel", plan.title, 'required maxlength="60"') +
          imageField(plan.image) +
          numberField("chips", "Startchips pro Person", plan.chips, 1, 99999),
      )
    case "new":
    case "edit":
      return editGame(act === "new" ? games.length : i)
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
          numberField("chips", "Chips", player.chips, 0, 99999) +
          numberField("points", "Punkte", player.points, 0, 999999999),
      )
    case "answer":
      return send("answer", { value: Number(value), id })
    case "close":
      if (state.players.some((p) => !p.submitted) && !confirm("Fehlende Spieler aussetzen lassen?")) return
      break
    case "skip":
      if (!confirm("Spiel ohne Wertung überspringen?")) return
      break
    case "restart":
      if (!confirm("Diese Runde neu starten? Alle Gebote und Antworten dieser Runde verfallen.")) return
      break
    case "finish":
      if (state.num < state.count && !confirm("Show jetzt beenden und die Sieger küren?")) return
      break
  }
  send(act)
})
document.addEventListener("submit", (event) => {
  event.preventDefault()
  const form = event.target
  const fd = new FormData(form),
    data = Object.fromEntries(fd)
  const plan = structuredClone(state?.plan)
  switch (form.getAttribute("id")) {
    case "join":
      return send("join", { room: data.room.toUpperCase(), name: data.name.trim() })
    case "settings":
      return savePlan({ ...plan, ...data, chips: Number(data.chips) })
    case "game-form": {
      const { index, option, ...g } = data
      g.size = Number(g.size || 1)
      g.mode = g.mode || "all"
      g.base = Number(g.base)
      g.factor = Number(g.factor)
      if (g.type !== "manual") g.answer = Number(g.answer)
      if (g.type === "quiz") g.options = fd.getAll("option")
      plan.games[index] = g
      return savePlan(plan)
    }
    case "play":
      return send("play", { sides: data })
    case "score":
      if (
        state.game.type !== "manual" &&
        activePlayers(state).some((p) => !p.answered) &&
        !confirm("Es fehlen Antworten. Trotzdem auswerten?")
      )
        return
      return send("score", { ...data, winners: fd.getAll("winner") })
    case "adjust":
      return send("adjust", data)
    case "add":
      form.reset()
      return send("add", data)
    default:
      return send(form.dataset.submit, { id: form.dataset.id, value: data.value })
  }
})
document.body.classList.toggle("tv", tv)
if (validCode(invited)) refresh(invited)
else landing()
