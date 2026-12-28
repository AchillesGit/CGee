import qr from "./assets/qr.js"
import { rank, formatMode, defaultPrizes, gameVideos } from "./games.js"
const tv = false
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  )
const num = (n) => n.toLocaleString("de-DE", { maximumFractionDigits: 8 })
const joinLink = (code, screen = false, share = false) => {
  const link = new URL("?raum=" + code + (screen ? "&tv=1" : ""), location.href)
  const lan = document.documentElement.dataset.lan
  if (share && lan && ["localhost", "127.0.0.1"].includes(link.hostname)) link.hostname = lan
  return link.href
}
const paths = {
  book: "M12 6a9 9 0 0 0-9-1v14a9 9 0 0 1 9 1 9 9 0 0 1 9-1V5a9 9 0 0 0-9 1Zm0 0v14",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  users:
    "M3 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M17 4q6 3 0 6 M18 14q4 1 3.5 6",
  host: "M4 21h16 M4 17h16l2-12-5.8 5-4.2-7-4.2 7L2 5Z",
  mute: "M11 4 5 9H2v6h3l6 5Z M16 10l5 5m0-5-5 5",
  sound: "M11 4 5 9H2v6h3l6 5Z M15 8q4 4 0 8 M18 4q8 8 0 16",
  full: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  shrink: "M9 3v6H3m12-6v6h6m0 6h-6v6M3 15h6v6",
  plus: "M4 12h16M12 4v16",
  close: "M5 5l14 14M5 19 19 5",
  tv: "M2 4h20v14H2zM8 21h8",
  edit: "M4 15 16 3l5 5-12 12-6 1z M13 6l5 5",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",
  up: "m5 15 7-7 7 7",
  down: "m5 9 7 7 7-7",
  chip: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  shuffle: "M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3",
}
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const button = (act, label, style = "", attrs = "") =>
  `<button type="button" class="${style}" data-act="${act}" ${attrs}>${label}</button>`
const tool = (act, label, symbol, index) =>
  button(act, icon(symbol), "icon", `title="${label}" aria-label="${label}" data-index="${index}"`)
const primary = (act, label, attrs = "") => button(act, label + icon("arrow"), "primary", attrs)
const heading = (symbol, title) => `<h2><i>${icon(symbol)}</i>${title}</h2>`
const kicker = (label) => `<div class="kicker">${label}</div>`
const emblem = `<div class="olympic-emblem" role="img" aria-label="Fünf Krokodilkränze in olympischer Anordnung">
  ${["blue", "silver", "red", "yellow", "green"].map((color) => `<img class="ring ${color}" src="./assets/wreath.webp" width="1280" height="1280" alt="">`).join("")}
</div>`
const ornament = '<div class="ornament" aria-hidden="true"><span>✦</span></div>'
const nextSubmit = (label) => `<button class="primary">${label}${icon("arrow")}</button>`
const field = (key, label, value, attrs = "") =>
  `<label>${label}<input name="${key}" value="${esc(value)}" ${attrs}></label>`
const numberField = (key, label, value, min, max) =>
  field(key, label, value, `type="number" inputmode="numeric" min="${min}" max="${max}" required`)
const tag = (label) => `<span class="tag">${label}</span>`
const cover = (image, alt = "") =>
  image && (image.startsWith("data:image/jpeg;base64,") || /^(https:\/\/|\.?\/?assets\/)[^\s]+$/i.test(image))
    ? `<span class="cover"><img referrerpolicy="no-referrer" src="${esc(image)}" alt="${esc(alt)}">${button("zoom", icon("full"), "icon", 'title="Bild im Vollbild" aria-label="Bild im Vollbild"')}</span>`
    : ""
function banner(title, subtitle, eyebrow, image) {
  return `<section class="banner">
    ${cover(image) || emblem}
    <div class="copy">${kicker(eyebrow)}<h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>
  </section>`
}
function qrImage(code) {
  const q = qr(0, "M")
  q.addData(joinLink(code, false, true))
  q.make()
  return q.createDataURL(6, 20)
}
const labelType = { manual: "Vor Ort", quiz: "Quiz", estimate: "Schätzen", buzzer: "Buzzer", jury: "Jury-Abstimmung", objects: "Gegenstände", laughter: "Nicht lachen", wavelength: "Wavelength (Skala)" }
const stake = (g, factor = g.factor) =>
  g.podium ? g.podium.join(" / ") + " Punkte" : g.mode === "all" || g.fixed ? num(g.prize) + " Punkte" + (g.mode === "all" ? " · ohne Einsatz" : " pro Gewinner") : g.base + " + Einsatz × " + factor
const nameOf = (p) => esc(p.name) + (p.mine ? " (du)" : "")
const playerBadge = (p) =>
  `<span class="player"><i>${esc(Array.from(p.name)[0].toUpperCase())}</i>${nameOf(p)}</span>`
const list = (rows) =>
  `<div class="list">${rows.map((row) => `<div class="line">${row}</div>`).join("")}</div>`
const wallet = (p) => `<strong class="balance">${icon("chip")}${num(p.chips)} Chips</strong>`
function lobby(s, me) {
  const plan = s.plan
  return (
    banner(
      s.title,
      "",
      "Lobby · " + s.count + " Spiele",
      s.image,
    ) +
    `
  <div class="split">
    <section class="panel">
      ${heading("users", "Mitspieler · " + s.players.length)}
      <p>${num(s.startChips)} Startchips pro Person</p>
      ${s.players.length ? list(s.players.map((p) => playerBadge(p) + (p.manual ? tag("Vor Ort") : "") + (s.host ? tool("remove", "Entfernen", "close", p.id) : ""))) : '<p class="empty">Warte auf die ersten Mitspieler …</p>'}
      ${s.host ? `<form id="add" class="inline">${field("name", "Ohne Handy hinzufügen", "", 'required maxlength="32" placeholder="Name"')}<button aria-label="Hinzufügen">${icon("plus")}</button></form>` : ""}
    </section>
    <section class="panel invite">
      <img width="170" height="170" src="${qrImage(s.code)}" alt="QR-Code zum Beitreten">
      <div><small>Spielcode</small><strong>${s.code}</strong></div>
      ${tv ? "" : button("copy", icon("copy") + "Link kopieren")}
    </section>
  </div>
  ${
    s.host
      ? `<section class="panel plan">
    <div class="bar"><h2>Spielplan</h2><div class="actions">
      ${button("settings", icon("edit") + "Show anpassen")}${button("shuffle", icon("shuffle") + "Mischen")}
      ${button("new", icon("plus") + "Spiel hinzufügen")}</div></div>
    ${list(
      plan.games.map(
        (
          g,
          i,
        ) => `<b class="index">${i + 1}</b><div class="grow"><strong>${esc(g.title)}</strong><small>${labelType[g.type]}${g.questions ? " · " + g.questions.length + (g.questions.length === 1 ? " Frage" : " Fragen") : ""}${g.scales ? " · " + g.regularCount + " Durchgänge" : ""}${gameVideos(g).length ? " · " + gameVideos(g).length + (gameVideos(g).length === 1 ? " Video" : " Videos") : ""} · ${formatMode(g)} · ${stake(g)}${g.tiered ? " · gestaffelt" : ""}</small></div>
    <div class="actions">${i ? tool("up", "Nach oben", "up", i) : ""}${i < plan.games.length - 1 ? tool("down", "Nach unten", "down", i) : ""}${tool("edit", "Spiel bearbeiten", "edit", i)}${plan.games.length > 1 ? tool("delete", "Spiel entfernen", "close", i) : ""}</div>`,
      ),
    )}
  </section>`
      : ""
  }`
  )
}
function controls(s) {
  const stageNames = {
    lobby: "Lobby",
    intro: "Ankündigung",
    bet: "Einsätze",
    lineup: "Aufstellung",
    live: "Spiel läuft",
    review: "Auflösung",
    result: "Auswertung",
    standings: "Zwischenstand",
    final: "Finale",
    tiebreak: "Stechen",
  }
  const me = s.players.find((p) => p.mine)
  return `<div class="bar status"><div class="actions ${me ? "self" : ""}">${tag(stageNames[s.stage])}<b>${s.host ? "Spielleitung" : tv ? "TV" : nameOf(me)}</b>
    ${me ? wallet(me) + "<b>" + num(me.points) + " Pkt.</b>" : ""}</div>
    ${
      s.host
        ? `<div class="actions">${s.stage === "lobby" ? primary("next", "Show starten", s.players.length ? "" : "disabled") : ["intro", "standings"].includes(s.stage) ? button("manage", "Spielplan bearbeiten") : ""}
</div>`
        : ""
    }
    ${button("scoreboard", "Punktestand")}${tv ? "<b>Raum " + s.code + "</b>" : ""}</div>`
}
function scoringRules(g) {
  const team = ["teams", "solo"].includes(g.mode)
  if (g.type === "jury") return "Alle stimmen geheim ab. Für Spieler zählt jede passende Jury-Stimme."
  if (g.type === "wavelength") return "Die Punkte zählen automatisch. Nach gleich vielen Durchgängen gewinnt das Team mit den meisten Punkten."
  if (g.type === "objects" || g.type === "laughter") return "Die Spielleitung erfasst das Ergebnis."
  if (g.estimatePoints) return "Je Frage: 7 bis 1 Punkte nach Abstand. Gleicher Abstand ergibt dieselben Punkte. Am Ende zählt die Summe."
  if (g.steal) return "Bei falscher Antwort ist der Gegner direkt zum Klauen dran. Die Spielleitung zählt laut und startet mit Weiter die nächste Frage."
  if (g.type === "buzzer")
    return (
      (team ? "Nach einem Fehler ist das Team" : "Nach einem Fehler bist du") +
      " für diese Frage gesperrt." +
      (g.questionCount > 1
        ? " Die meisten Treffer gewinnen. Bei Gleichstand zählt die kürzere Gesamtzeit."
        : "")
    )
  if (g.type === "quiz")
    return (
      (team
        ? "Alle antworten. Pro Team zählt die schnellste richtige Antwort."
        : "Die schnellste richtige Antwort zählt.") +
      (g.questionCount > 1
        ? " Die meisten Treffer gewinnen. Bei Gleichstand zählt die kürzere Gesamtzeit."
        : "")
    )
  return (
    (team ? "Alle schätzen. Der beste Tipp zählt fürs Team." : "Der kleinste Abstand gewinnt.") +
    (g.questionCount > 1
      ? " Zuerst zählt die Zahl der abgegebenen Tipps, dann die niedrigste Summe der Plätze."
      : "")
  )
}
function gameHead(s) {
  const g = s.game
  return `<section class="panel game ${g.type} ${s.stage}">
    <div>${kicker("Spiel " + s.num + " von " + s.count + " · " + formatMode(g))}
    <h1>${esc(g.title)}</h1>
    ${["intro", "bet", "live"].includes(s.stage) ? `<p>${esc(g.rules)}</p>` : ""}
    ${["intro", "bet"].includes(s.stage) && g.type !== "manual" ? `<p class="rules">${esc(scoringRules(g))}</p>` : ""}
    <div class="actions">${tag("Sieg · " + stake(g, s.factor ?? g.factor))}
      ${g.tiered ? tag(g.mode === "all" ? "100 / 50 / 25 %" : "100 / 50 %") : ""}
      ${g.questionCount > 1 ? tag(g.questionCount + " Fragen") : ""}
    </div></div>
    ${s.host && g.hostNotes ? `<details><summary>Notizen für die Spielleitung</summary><p style="white-space:pre-line">${esc(g.hostNotes)}</p></details>` : ""}
    ${cover(g.image) || (s.stage === "intro" ? `<div class="round-number" aria-hidden="true">${s.num}</div>` : "")}</section>`
}
const activePlayers = (s) => s.players.filter((p) => p.side && (!(s.event?.estimateTie || (s.stage === "tiebreak" && s.event?.tiePool)) || s.event.tiePool.includes(p.id)))
function progress(done, total, what) {
  return `<div class="progress"><b>${done} von ${total} ${what}</b><progress value="${done}" max="${total}"></progress></div>`
}
function bidForm(p, s) {
  const max = Math.min(s.maxBid, p.chips || (s.freeChip ? 1 : 0))
  if (max < s.minBid || (!p.chips && !s.freeChip)) return `<p>${nameOf(p)} · Guthaben reicht nicht zum Bieten.</p>`
  return `<form class="inline" data-submit="bid" data-id="${p.id}">${numberField("value", nameOf(p) + " · bis " + num(max) + (p.chips ? " Chips" : " Freichip"), p.chips ? "" : 1, s.minBid, max)}
    <button class="primary">Setzen</button></form>`
}
function betting(s, me) {
  const count = s.players.filter((p) => p.submitted).length
  return `<section class="panel"><h2>Verdeckt setzen</h2>
    <p>${s.game.mode === "solo" ? "Das höchste Gebot spielt gegen den Rest." : "Die höchsten Gebote sichern die Plätze. Bei Gleichstand entscheidet das Los."}
    Nur wer antritt, zahlt einmal für das ganze Spiel.</p>
    ${tag("Mindestens " + num(s.minBid) + (s.minBid === 1 ? " Chip" : " Chips") + ", höchstens dein Guthaben")}
    ${s.freeChip && (me?.chips === 0 || !me) ? "<small>Bei 0 Chips kannst du 1 Freichip setzen.</small>" : ""}
    ${progress(count, s.players.length, "haben gesetzt")}
    ${me ? (me.submitted ? tag("Dein Einsatz · " + me.bid + " Chips") : bidForm(me, s)) : ""}
    ${list(s.players.map((p) => (p.manual && s.host && !p.submitted ? bidForm(p, s) : playerBadge(p) + (p.submitted ? tag("Gesetzt") : "Wartet"))))}
    ${s.host ? primary("close", "Einsätze aufdecken", count ? "" : "disabled") : ""}
  </section>`
}
const teamName = (side) => ({ A: "Team A", B: "Team B", single: "Spielt mit" })[side] || "Setzt aus"
function lineup(s) {
  const change = s.host && s.game.mode !== "all"
  const sorted = [...s.players].sort((a, b) => (b.bid ?? -1) - (a.bid ?? -1))
  return `<section class="panel"><h2>Aufstellung</h2>
    ${change ? (s.game.finalTeams ? "<p>Finale: Teams manuell anhand der Punkte der sechs Mitspielenden setzen. A: 1/4/6 · B: 2/3/5.</p>" : "<p>Die Startplätze sind vorgeschlagen. Du kannst die Aufstellung vor dem Start ändern.</p>") : ""}
    <form id="play">${list(
      sorted.map(
        (p) =>
          playerBadge(p) +
          `<b>${p.submitted ? p.bid + " Chips" : "Kein Gebot"} · ${p.points} Punkte</b>` +
          (change && p.submitted
            ? `<select name="${p.id}" aria-label="Team von ${esc(p.name)}">${(s.game.mode === "entrants" ? ["single", ""] : ["A", "B", ""]).map((side) => `<option value="${side}" ${(p.side || "") === side ? "selected" : ""}>${teamName(side)}</option>`).join("")}</select>`
            : tag(teamName(p.side))),
      ),
    )}
    ${s.host ? nextSubmit("Spiel starten") : ""}</form></section>`
}
const letters = ["A", "B", "C", "D"]
function answerForm(g, p, manual = false) {
  if (g.type === "quiz")
    return `${manual ? playerBadge(p) : ""}<div class="answers">${g.options.map((o, i) => button("answer", "<b>" + letters[i] + "</b>" + esc(o), "choice", `data-value="${i}" data-id="${p.id}"`)).join("")}</div>`
  if (g.answerFormat === "duration") return `<form class="inline" data-submit="answer" data-id="${p.id}">${field("value", manual ? nameOf(p) + " · Tipp in Minuten" : "Dein Tipp in Minuten", "", 'required inputmode="decimal" placeholder="z. B. 1,4"')}<button class="primary">Abgeben</button></form>`
  return `<form class="inline" data-submit="answer" data-id="${p.id}">${field("value", manual ? nameOf(p) : "Deine Schätzung", "", 'type="number" step="any" min="-1000000000000" max="1000000000000" inputmode="decimal" required')}<button class="primary">Abgeben</button></form>`
}
function buzzButton(p, manual = false) {
  return button(
    "buzz",
    manual ? esc(p.name) + " · Buzzern" : "Buzzern",
    manual ? "secondary" : "buzz",
    `data-id="${p.id}"`,
  )
}
function buzzer(s, me) {
  const active = activePlayers(s)
  const first = active.find((p) => p.id === s.buzzerId)
  const locked = (p) =>
    p.answered || (p.side !== "single" && active.some((other) => other.side === p.side && other.answered))
  if (first)
    return `<div class="buzz-status" role="status">${tag(first.side === "single" ? "Zuerst gebuzzert" : teamName(first.side))}
    <h2>${first.mine ? "Du bist dran!" : esc(first.name) + " ist dran!"}</h2>
    <p>${first.mine ? "Sag deine Antwort laut." : "Die Spielleitung bewertet die Antwort."}</p></div>`
  return `<div class="buzz-status" role="status">
    ${s.attempt ? tag("Falsch · Buzzer wieder offen") : ""}
    ${me ? (!me.side ? tag("Du setzt aus") : locked(me) ? "<p>Für diese Frage gesperrt.</p>" : buzzButton(me)) : "<h2>Wer buzzert zuerst?</h2>"}
    ${
      s.host
        ? active
            .filter((p) => p.manual && !locked(p))
            .map((p) => buzzButton(p, true))
            .join("")
        : ""
    }
  </div>`
}
function question(s, me) {
  const g = s.game,
    active = activePlayers(s)
  const answering = me && active.some((p) => p.id === me.id) && !me.answered
  const head = `<div class="bar">${tag(s.event?.estimateTie ? "Stechfrage " + (s.event.tieIndex + 1) : "Frage " + s.questionNo + " von " + g.questionCount)}${me?.side && me.side !== "single" ? tag(teamName(me.side)) : ""}</div>
    <div id="countdown" class="countdown" role="timer" aria-label="Countdown"></div><div id="question" hidden>
    ${!g.hostOnlyQuestion || s.host ? `<div class="prompt"><h2 class="question">${esc(g.question)}</h2>${cover(g.questionImage)}</div>` : ""}`
  if (g.type === "buzzer") return head + buzzer(s, me) + "</div>"
  return (
    head +
    `
    ${answering ? answerForm(g, me) : g.type === "quiz" ? `<div class="answers">${g.options.map((o, i) => `<div class="choice"><b>${letters[i]}</b>${esc(o)}</div>`).join("")}</div>` : ""}
    ${me ? (me.answered ? tag("Antwort gespeichert · " + (g.type === "quiz" ? letters[me.reply] : formatEstimate(g, me.reply))) : !me.side ? tag("Du setzt aus") : "") : ""}
    ${progress(active.filter((p) => p.answered).length, active.length, "Antworten")}
    ${
      s.host
        ? active
            .filter((p) => p.manual && !p.answered)
            .map((p) => answerForm(g, p, true))
            .join("")
        : ""
    }
  </div>`
  )
}
function manualChoices(s, correction = false) {
  const g = s.game,
    active = activePlayers(s)
  const tiedTeams = g.mode !== "all" && new Set(active.filter((p) => p.place === 1).map((p) => p.side)).size > 1
  const choices =
    ["all", "entrants"].includes(g.mode)
      ? active.map((p) => [p.id, esc(p.name)])
      : ["A", "B"].map((side) => [
          side,
          teamName(side) +
            " · " +
            active
              .filter((p) => p.side === side)
              .map((p) => esc(p.name))
              .join(", "),
        ])
  return list(
    choices.map(([key, name]) => {
      const place = active.find((p) => ["all", "entrants"].includes(g.mode) ? p.id === key : p.side === key)?.place
      if (!s.host) return `<strong>${name}</strong>`
      if (["all", "entrants"].includes(g.mode) && (g.tiered || (correction && g.podium)))
        return `<label class="bar placing">${name}
      <select name="${key}"><option value="">Kein Gewinn</option>
      ${[1, 2, 3].map((n) => `<option value="${n}" ${correction && place === n ? "selected" : ""}>${n}. Platz · ${[100, 50, 25][n - 1]} %</option>`).join("")}</select></label>`
      return `<label class="select"><input type="${["all", "entrants"].includes(g.mode) ? "checkbox" : "radio"}" name="winner" value="${key}" ${correction && place === 1 && !tiedTeams ? "checked" : ""}>${name}</label>`
    }),
  ) + (correction && ["teams", "solo"].includes(g.mode) ? `
    <label class="select"><input type="radio" name="winner" value="tie" ${tiedTeams ? "checked" : ""}>Unentschieden · beide Teams gewinnen</label>
    <label class="select"><input type="radio" name="winner" value="" ${active.some((p) => p.place === 1) ? "" : "checked"}>Niemand hat gewonnen</label>` : "")
}
function scoringControls(s) {
  const g = s.game,
    last = s.questionNo >= g.questionCount
  const factor =
    g.mode !== "all" && !g.fixed && last ? numberField("factor", "Multiplikator", s.factor ?? g.factor, 1, 100) : ""
  if (g.type === "buzzer")
    return `
    ${g.answer ? `<details><summary>Musterlösung anzeigen · am geteilten Bildschirm sichtbar</summary><p>${esc(g.answer)}</p></details>` : ""}
    <div class="inline">${factor}${
      s.buzzerId
        ? '<button class="wrong" data-verdict="wrong">Falsch</button><button class="primary" data-verdict="correct">Richtig</button>'
        : "<button>Ohne Treffer auflösen</button>"
    }${g.steal ? button("skipQuestion", "Überspringen") : ""}</div>`
  return `<div class="inline">${factor}${nextSubmit(last ? "Auswerten" : "Frage auflösen")}</div>`
}
function live(s, me) {
  const manual = s.game.type === "manual"
  return `<section class="panel">
    ${manual ? `<h2>${s.host ? "Wer hat gewonnen?" : "Jetzt spielen"}</h2>` : question(s, me)}
    ${
      manual || s.host
        ? `<form id="score" ${manual ? "" : "hidden"}>
    ${manual && s.game.allowNone ? "<p>Keinen, einen oder zwei Gewinner auswählen. Zwei Gewinner teilen die zwölf Punkte.</p>" : ""}${manual ? manualChoices(s) : ""}
    ${s.host ? scoringControls(s) : ""}
    </form>`
        : ""
    }</section>`
}
const points = (p) => `<b>${num(p.points)} Pkt.</b>`
const seconds = (ms) => (ms / 1000).toFixed(3).replace(".", ",") + " s"
function formatEstimate(g, value) {
  if (g.answerFormat !== "duration") return num(value)
  return num(Math.round((value / 60) * 100) / 100) + " Minuten"
}
function answerDetail(g, p) {
  if (!p.answered) return g.type === "buzzer" ? "Nicht gebuzzert" : "Keine Antwort"
  if (g.type === "estimate") return "Tipp " + formatEstimate(g, p.reply) + " · Abstand " + formatEstimate(g, Math.abs(g.answer - p.reply))
  const value = g.type === "quiz" ? letters[p.reply] : p.reply ? "Richtig" : "Falsch"
  return value + " · " + seconds(p.ms)
}
function juryVotes(s) {
  const votes = new Map()
  for (const p of s.players)
    if (!p.side && p.reply !== null) votes.set(p.reply, (votes.get(p.reply) ?? 0) + 1)
  return votes
}
function result(s) {
  const g = s.game,
    review = s.stage === "review",
    digital = ["quiz", "estimate", "buzzer"].includes(g.type)
  const solution = !digital
    ? ""
    : g.type === "quiz"
      ? letters[g.answer] + " · " + esc(g.options[g.answer])
      : g.type === "buzzer"
        ? esc(g.answer)
        : formatEstimate(g, g.answer)
  const position = (p) => (review ? p.questionPlace : p.place)
  // Matching jury votes of this question alone; hits holds the running total.
  const votes = g.type === "jury" && review ? juryVotes(s) : null
  const roundHits = (p) => (votes && p.side && p.reply !== null ? votes.get(p.reply) ?? 0 : 0)
  const sorted = [...s.players].sort(
    (a, b) => roundHits(b) - roundHits(a) || !!b.side - !!a.side || (position(a) ?? Infinity) - (position(b) ?? Infinity) || b.gained - a.gained,
  )
  return `<section class="panel">
    <h2>${review ? "Auflösung" : "Spielergebnis"}</h2>
    ${
      digital
        ? `<div class="prompt"><div><small>Frage ${s.questionNo} von ${g.questionCount}</small><p>${esc(g.question)}</p>
      ${solution ? `<strong>Richtige Antwort · ${solution}</strong>` : ""}</div>${cover(g.questionImage)}</div>
        ${g.answerImage ? `<figure class="answer-picture"><figcaption>Antwortbild</figcaption>${cover(g.answerImage, "Bild zur richtigen Antwort")}</figure>` : ""}`
        : ""
    }
    ${g.type === "jury" ? `<h3>${esc(g.question)}</h3>` : ""}
    ${votes ? `<p>Jury-Stimmen: <b>${[...votes].sort((a, b) => b[1] - a[1]).map(([i, n]) => esc(g.candidates[i]) + " (" + n + ")").join(" · ") || "keine"}</b></p>
      ${sorted.some(roundHits) ? "" : "<p>Kein Treffer in dieser Runde.</p>"}` : ""}
    ${!(g.type === "jury" && review) && !sorted.some((p) => position(p) === 1) ? "<p>Niemand hat gewonnen.</p>" : ""}
    ${list(
      sorted.map((p) => {
        const details = []
        if (!p.side) details.push(g.type === "jury" ? "Jury" : "Ausgesetzt")
        else {
          if (p.side !== "single") details.push(teamName(p.side), p.bid + " Chips")
          if (digital) details.push(answerDetail(g, p))
          if (g.type === "jury" || g.type === "objects") details.push(p.hits + (votes ? " Treffer insgesamt" : " Treffer"))
          if (g.type === "wavelength") details.push(p.hits + " Punkte im Spiel")
          if (g.type === "jury" && p.reply !== null) details.push("Tipp: " + esc(g.candidates[p.reply]))
          if (g.questionCount > 1 && digital)
            details.push(
              g.estimatePoints ? p.hits + " Schätzpunkte" : g.type === "estimate"
                ? p.hits + " Tipps · Platzsumme " + p.metric
                : p.hits + " Treffer · " + seconds(p.metric * 1000),
            )
          if (!review && g.questionCount > 1 && p.questionPlace)
            details.push("Letzte Frage · Platz " + p.questionPlace)
        }
        return `${position(p) ? `<b class="index">${position(p)}.</b>` : ""}
          <div class="grow">${playerBadge(p)}<small>${details.join(" · ")}</small></div>
          ${votes && p.side ? `<strong class="${roundHits(p) ? "gold" : ""}">${roundHits(p) ? "+" + roundHits(p) + " Treffer" : "Kein Treffer"}</strong>` : ""}
          ${position(p) === 1 ? icon("host") : ""}${review ? "" : `<strong class="${p.gained ? "gold" : ""}">+${num(p.gained)} Pkt.</strong>`}`
      }),
    )}
    ${s.host ? `<div class="actions">${!review ? button("correctResult", "Gewinner ändern") : ""}${review ? primary("nextQuestion", s.event?.estimatePending ? "Stechfrage starten" : g.type === "jury" && s.questionNo === g.questionCount ? "Spiel abschließen" : "Weiter") : primary("standings", "Zum Zwischenstand")}</div>` : ""}</section>`
}
function standings(s) {
  const final = s.stage === "final"
  const prizes = s.prizes ?? defaultPrizes
  return `${
    final
      ? `<section class="panel final">${emblem}${kicker("Endstand · " + esc(s.title))}<h1>Siegerehrung</h1>
    <div class="podium">${[2, 1, 3]
      .map((r) => {
        const group = s.players.filter((p) => rank(s.players, p) === r)
        if (!group.length) return ""
        const prize = prizes[r - 1]
        return `<article class="place${r}">${icon("host")}<h2>${group.map((p) => esc(p.name)).join(" & ")}</h2>${points(group[0])}<div><strong>${r}</strong>${cover(prize.image)}${esc(prize.title)}</div></article>`
      })
      .join("")}</div></section>`
      : ""
  }
    <section class="panel standings">
      <h2>${final ? "Gesamtwertung" : "Zwischenstand"}</h2>
      ${list(
        s.players.map((p) => {
          const position = rank(s.players, p)
          const delta = rank(s.players, p, true) - position
          return `<span class="meter" style="width:${(100 * p.points) / Math.max(1, s.players[0].points)}%"></span><strong class="index">${position}.</strong><div class="grow">${playerBadge(p)}
        ${delta && !final ? tag((delta > 0 ? "↑ " : "↓ ") + Math.abs(delta)) : ""}</div>${wallet(p)}${points(p)}${!final && p.gained ? tag("+" + p.gained + " zuletzt") : ""}
        ${s.host && !final ? tool("adjust", "Spielstand korrigieren", "edit", p.id) : ""}`
        }),
      )}
      ${s.host && !final ? `<div class="actions">${s.num < s.count ? button("finish", "Früher beenden") + primary("next", "Nächstes Spiel") : primary("finish", "Siegerehrung")}</div>` : ""}
      ${s.host && !final ? `<div class="actions">${button("correctResult", "Gewinner ändern")}${button("restart", "Spiel neu starten", "quiet")}</div>` : ""}
      ${final && !tv ? '<a class="button" href="./">Zur Startseite</a>' : ""}
    </section>`
}
function gameScore(s) {
  const active = activePlayers(s)
  const teams = ["teams", "solo"].includes(s.game.mode)
  const unit = s.game.estimatePoints ? "Schätzpunkte" : s.game.type === "wavelength" ? "Punkte" : "Treffer"
  const entries = teams ? ["A", "B"].map((side) => {
    const group = active.filter((p) => p.side === side)
    return { hits: group[0]?.hits ?? 0, name: `<strong>${teamName(side)} · ${group.map((p) => esc(p.name)).join(", ")}</strong>` }
  }) : active.map((p) => ({ hits: p.hits, name: playerBadge(p) }))
  // The server orders players by show total, so rank this list by the current game instead.
  const rows = entries.sort((a, b) => b.hits - a.hits).map((e) => `${e.name}<b>${num(e.hits)} ${unit}</b>`)
  return `<section class="panel"><h2>Spielstand</h2>${list(rows)}</section>`
}
function jury(s, me) {
  const voting = me && !me.answered
  return `<section class="panel"><h2>Frage ${s.questionNo} von ${s.game.questionCount}</h2>
    <h2>${esc(s.game.question)}</h2>
    ${tag(!me ? "Spielleitung · ohne Stimme" : !me.side ? "Jury-Stimme" : "Dein Tipp zur Jury")}
    ${voting ? `<form data-submit="vote"><label>Name auswählen<select name="value">${s.game.candidates.map((name, i) => `<option value="${i}">${esc(name)}</option>`).join("")}</select></label>${nextSubmit("Geheim abgeben")}</form>` : !tv && me ? "<p>Stimme gespeichert.</p>" : ""}
    ${progress(s.players.filter((p) => p.answered).length, s.players.length, "Stimmen")}
    ${s.host ? `<form id="score">${nextSubmit("Trotzdem aufdecken")}</form>` : ""}
  </section>${gameScore(s)}`
}
function tiebreak(s) {
  const g = s.game
  const active = activePlayers(s)
  const options = ["all", "entrants"].includes(g.mode)
    ? active.map((p) => [p.id, p.name]) : [["A", "Team A"], ["B", "Team B"]]
  return `<section class="panel"><h2>Stechen</h2><p>${g.type === "jury" ? "Backup-Fragen analog spielen und die Punkte eintragen. Danach den Sieger auswählen; falls nötig Schnick-Schnack-Schnuck." : "Gleichstand: Die Spielleitung führt das beschriebene Stechen durch und trägt den Sieger ein."}</p>
    ${s.host && g.backup ? `<ol>${g.backup.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>` : ""}
    ${s.host && g.type === "jury" ? `<form id="tie-points">${active.map((p) => numberField(p.id, esc(p.name) + " · Treffer gesamt", p.hits, 0, 99999)).join("")}${nextSubmit("Punkte speichern")}</form>` : ""}
    ${s.host && g.estimatePoints ? `<form id="resolve-podium">${s.players.map((p) => numberField(p.id, esc(p.name) + " · Endplatz", p.place, 1, s.players.length)).join("")}${nextSubmit("Platzierung bestätigen")}</form>` : s.host ? `<form id="resolve-tie"><label>Gewinner<select name="winner">${options.map(([key, name]) => `<option value="${key}">${esc(name)}</option>`).join("")}</select></label>${nextSubmit("Sieg bestätigen")}</form>` : "<p>Die Spielleitung entscheidet das Stechen.</p>"}</section>${gameScore(s)}`
}
// Scale from 0 (left) to 100 (right) on a half circle.
function wavePoint(value, radius) {
  const angle = Math.PI * (1 - value / 100)
  return (200 + radius * Math.cos(angle)).toFixed(2) + " " + (205 - radius * Math.sin(angle)).toFixed(2)
}
function waveSector(from, to, className) {
  const a = Math.max(0, from), b = Math.min(100, to)
  return a >= b ? "" : `<path class="${className}" d="M200 205 L${wavePoint(a, 180)} A180 180 0 0 1 ${wavePoint(b, 180)} Z"/>`
}
function dial(s) {
  const { target, pointer } = s.event
  const shown = Number.isFinite(target)
  const zones = shown
    ? [[-12.5, 2], [-7.5, 3], [-2.5, 4], [2.5, 3], [7.5, 2]].map(([start, value]) => {
        const middle = target + start + 2.5
        return waveSector(target + start, target + start + 5, "zone" + value) +
          (middle > 1 && middle < 99 ? `<text x="${wavePoint(middle, 162).split(" ")[0]}" y="${wavePoint(middle, 162).split(" ")[1]}">${value}</text>` : "")
      }).join("")
    : ""
  return `<div class="dial"><svg viewBox="0 0 400 226" role="img" aria-label="Skala, Zeiger bei ${pointer} von 100${shown ? ", Zielmitte bei " + target : ""}">
      <path class="face" d="M20 205 A180 180 0 0 1 380 205 Z"/>${zones}
      <line id="needle" x1="200" y1="205" x2="200" y2="33" transform="rotate(${waveAngle(pointer)} 200 205)"/><circle cx="200" cy="205" r="15"/>
    </svg><div class="ends"><strong>${esc(s.game.scale?.left)}</strong><strong>${esc(s.game.scale?.right)}</strong></div></div>`
}
const waveAngle = (value) => (value - 50) * 1.8
function wavelength(s, me) {
  const e = s.event, regular = s.game.regularCount
  const reveal = e.phase === "reveal"
  const team = activePlayers(s).filter((p) => p.side === e.side)
  const giver = team.find((p) => p.id === e.giver)
  const mineToGive = !!giver?.mine
  const guessing = !reveal && !mineToGive && (s.host || me?.side === e.side)
  const names = team.filter((p) => p !== giver).map((p) => esc(p.name)).join(", ")
  const hint = reveal ? `<h2>${e.score ? "+" + e.score + " Punkte für " : "Daneben. 0 Punkte für "}${teamName(e.side)}</h2>`
    : mineToGive ? "<h2>Du gibst den Hinweis</h2><p>Nur du siehst das Ziel. Nenne laut einen Begriff, der genau dort auf die Skala passt. Handy nicht zeigen.</p>"
      : `<h2>${giver ? esc(giver.name) + " gibt den Hinweis" : "Die Spielleitung gibt den Hinweis"}</h2><p>${names} ${team.length - (giver ? 1 : 0) === 1 ? "stellt" : "stellen"} den Zeiger.</p>`
  return `<section class="panel wave"><div class="bar">${tag(e.turn < regular ? `Runde ${Math.floor(e.turn / 2) + 1} · Durchgang ${e.turn + 1} von ${regular}` : "Stechen · Ersatzskala " + (e.turn - regular + 1))}${tag(teamName(e.side) + " ist dran")}</div>
    ${hint}${dial(s)}
    ${guessing ? `<label>Zeiger einstellen<input type="range" name="pointer" id="pointer" min="0" max="100" step="1" value="${e.pointer}"></label>
      <div class="actions">${s.host ? button("waveClue", e.hostClue ? "Ziel verbergen" : "Ziel hier zeigen", "", `data-value="${!e.hostClue}"`) : ""}${button("waveLock", "Zeiger festlegen", "primary")}</div>` : ""}
    ${s.host && !reveal && (!giver || giver.manual) && !e.hostClue ? `<p>${giver ? esc(giver.name) + " spielt ohne Handy." : teamName(e.side) + " besteht aus einer Person."} Über „Ziel hier zeigen“ erscheint das Ziel auf diesem Bildschirm. Wer rät, schaut solange weg.</p>` : ""}
    ${s.host && reveal ? `<div class="actions">${primary("waveNext", "Weiter")}</div>` : ""}
  </section>${gameScore(s)}`
}
function eventLive(s, me) {
  const g = s.game
  if (g.type === "jury") return jury(s, me)
  if (g.type === "wavelength") return wavelength(s, me)
  if (g.type === "objects") {
    const step = s.event.objects ?? 0
    const side = step < 5 ? "A" : "B"
    const p = s.players.find((p) => p.side === side)
    return `<section class="panel"><h2>${esc(p?.name)} · Gegenstand ${step % 5 + 1} von 5</h2>
      ${s.host ? [true, false].map((correct) => button("objectJudge", correct ? "Richtig" : "Falsch", correct ? "primary" : "wrong", `data-value="${correct}" data-index="${step}"`)).join("") : ""}
      </section>${gameScore(s)}`
  }
  if (g.type === "laughter") return `<section class="panel"><h2>Lacher zählen</h2>${["A", "B"].map((side) => `<article><h2>${teamName(side)} · −${s.event[side] ?? 0}</h2><p>${activePlayers(s).filter((p) => p.side === side).map((p) => esc(p.name)).join(", ")}</p>${s.host ? button("laugh", "Lacher Team " + side, "primary", `data-value="${side}"`) + button("undoLaugh", "Rückgängig Team " + side, "", `data-value="${side}" ${s.event[side] ? "" : "disabled"}`) : ""}</article>`).join("")}${s.host ? primary("completeCounters", "Spiel auswerten") : ""}</section>`
  return live(s, me) + (g.type !== "manual" ? gameScore(s) : "")
}

function cumulative(s) {
  return `<section class="panel standings"><h2>Zwischenstand</h2>${list(s.players.map((p) => `<b class="index">${rank(s.players, p)}.</b><div class="grow">${playerBadge(p)}</div><b>${p.points} Punkte</b>${wallet(p)}${tag("+" + p.gained + " zuletzt")}`))}</section>`
}

function content(s) {
  const me = s.players.find((p) => p.mine)
  if (s.stage === "lobby") return lobby(s, me)
  if (s.stage === "final" || s.stage === "standings") return standings(s)
  const body = {
    intro: () =>
      s.host
        ? `<div class="actions">${button("skip", "Spiel überspringen")}${s.game.mode === "all" ? primary("play", "Spiel starten") : primary("bet", "Setzphase öffnen")}</div>`
        : s.game.mode === "all"
          ? "<p>Gleich geht’s los. Alle spielen mit.</p>"
          : "<p>Gleich beginnt die Setzphase.</p>",
    bet: betting,
    lineup,
    live: (s, me) => eventLive(s, me),
    tiebreak,
    review: (s) => result(s) + gameScore(s),
    result: (s) => result(s) + cumulative(s),
  }
  return (
    gameHead(s) +
    body[s.stage](s, me) +
    (s.host && ["bet", "lineup", "live", "review", "result"].includes(s.stage)
      ? button("restart", "Spiel neu starten", "quiet")
      : "")
  )
}

export {
  manualChoices,
  waveAngle,
  esc,
  joinLink,
  icon,
  button,
  tool,
  heading,
  emblem,
  ornament,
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
}
