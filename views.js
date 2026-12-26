import qr from "./assets/qr.js"
import { rank, formatMode, defaultPrizes } from "./games.js"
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
    ? `<img class="cover" referrerpolicy="no-referrer" src="${esc(image)}" alt="${esc(alt)}">`
    : ""
function banner(title, subtitle, eyebrow, image) {
  return `<section class="banner">
    ${cover(image) || emblem}
    <div class="copy">${kicker(eyebrow)}<h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>
  </section>`
}
function qrImage(code) {
  const q = qr(0, "M")
  q.addData(joinLink(code, false, true))
  q.make()
  return q.createDataURL(6, 20)
}
const labelType = { manual: "Vor Ort", quiz: "Quiz", estimate: "Schätzen", buzzer: "Buzzer" }
const stake = (g, factor = g.factor) =>
  g.mode === "all" ? num(g.prize) + " Punkte · ohne Einsatz" : g.base + " + Einsatz × " + factor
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
      me
        ? "Du bist dabei. Die Spielleitung startet die Show."
        : "Alle bereit? Scannt den QR-Code und spielt mit.",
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
        ) => `<b class="index">${i + 1}</b><div class="grow"><strong>${esc(g.title)}</strong><small>${labelType[g.type]}${g.questions ? " · " + g.questions.length + (g.questions.length === 1 ? " Frage" : " Fragen") : ""} · ${formatMode(g)} · ${stake(g)}${g.tiered ? " · gestaffelt" : ""}</small></div>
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
  }
  const me = s.players.find((p) => p.mine)
  return `<div class="bar status"><div class="actions ${me ? "self" : ""}">${tag(stageNames[s.stage])}<b>${s.host ? "Spielleitung" : tv ? "TV" : nameOf(me)}</b>
    ${me ? wallet(me) + "<b>" + num(me.points) + " Pkt.</b>" : ""}</div>
    ${
      s.host
        ? `<div class="actions">${s.stage === "lobby" ? primary("next", "Show starten", s.players.length ? "" : "disabled") : ""}
      <small>Admin-Bildschirm per HDMI teilen</small></div>`
        : ""
    }
    ${tv ? "<b>Raum " + s.code + "</b>" : ""}</div>`
}
function scoringRules(g) {
  const team = g.mode !== "all"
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
    ${cover(g.image) || (s.stage === "intro" ? `<div class="round-number" aria-hidden="true">${s.num}</div>` : "")}</section>`
}
const activePlayers = (s) => s.players.filter((p) => p.side)
function progress(done, total, what) {
  return `<div class="progress"><b>${done} von ${total} ${what}</b><progress value="${done}" max="${total}"></progress></div>`
}
function bidForm(p) {
  return `<form class="inline" data-submit="bid" data-id="${p.id}">${numberField("value", nameOf(p) + " · bis " + num(Math.max(p.chips, 1)) + (p.chips ? " Chips" : " Freichip"), p.chips ? "" : 1, 0, Math.max(p.chips, 1))}
    <button class="primary">Setzen</button></form>`
}
function betting(s, me) {
  const count = s.players.filter((p) => p.submitted).length
  return `<section class="panel"><h2>Verdeckt setzen</h2>
    <p>${s.game.mode === "solo" ? "Das höchste Gebot spielt gegen den Rest." : "Die höchsten Gebote sichern die Plätze. Bei Gleichstand entscheidet das Los."}
    Nur wer antritt, zahlt einmal für das ganze Spiel.</p>
    ${tag("Setze realistisch – meist reichen 5 bis 20 Chips.")}
    ${me?.chips === 0 || !me ? "<small>Bei 0 Chips kannst du 1 Freichip setzen.</small>" : ""}
    ${progress(count, s.players.length, "haben gesetzt")}
    ${me ? (me.submitted ? tag("Dein Einsatz · " + me.bid + " Chips") : bidForm(me)) : ""}
    ${list(s.players.map((p) => (p.manual && s.host && !p.submitted ? bidForm(p) : playerBadge(p) + (p.submitted ? tag("Gesetzt") : "Wartet"))))}
    ${s.host ? primary("close", "Einsätze aufdecken", count ? "" : "disabled") : ""}
  </section>`
}
const teamName = (side) => ({ A: "Team A", B: "Team B", single: "Spielt mit" })[side] || "Setzt aus"
function lineup(s) {
  const change = s.host && s.game.mode !== "all"
  const sorted = [...s.players].sort((a, b) => (b.bid ?? -1) - (a.bid ?? -1))
  return `<section class="panel"><h2>Aufstellung</h2>
    ${change ? "<p>Die Teams sind vorgeschlagen. Du kannst sie vor dem Start ändern.</p>" : ""}
    <form id="play">${list(
      sorted.map(
        (p) =>
          playerBadge(p) +
          `<b>${p.submitted ? p.bid + " Chips" : "Kein Gebot"}</b>` +
          (change && p.submitted
            ? `<select name="${p.id}" aria-label="Team von ${esc(p.name)}">${["A", "B", ""].map((side) => `<option value="${side}" ${(p.side || "") === side ? "selected" : ""}>${teamName(side)}</option>`).join("")}</select>`
            : tag(teamName(p.side))),
      ),
    )}
    ${s.host ? nextSubmit("Spiel starten") : ""}</form></section>`
}
const letters = ["A", "B", "C", "D"]
function answerForm(g, p, manual = false) {
  if (g.type === "quiz")
    return `${manual ? playerBadge(p) : ""}<div class="answers">${g.options.map((o, i) => button("answer", "<b>" + letters[i] + "</b>" + esc(o), "choice", `data-value="${i}" data-id="${p.id}"`)).join("")}</div>`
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
  const answering = me?.side && !me.answered
  const head = `<div class="bar">${tag("Frage " + s.questionNo + " von " + g.questionCount)}${me?.side && me.side !== "single" ? tag(teamName(me.side)) : ""}</div>
    <div id="countdown" class="countdown" role="timer" aria-label="Countdown"></div><div id="question" hidden>
    <div class="prompt"><h2 class="question">${esc(g.question)}</h2>${cover(g.questionImage)}</div>`
  if (g.type === "buzzer") return head + buzzer(s, me) + "</div>"
  return (
    head +
    `
    ${answering ? answerForm(g, me) : g.type === "quiz" ? `<div class="answers">${g.options.map((o, i) => `<div class="choice"><b>${letters[i]}</b>${esc(o)}</div>`).join("")}</div>` : ""}
    ${me ? (me.answered ? tag("Antwort gespeichert · " + (g.type === "quiz" ? letters[me.reply] : num(me.reply))) : !me.side ? tag("Du setzt aus") : "") : ""}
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
    g.mode === "all"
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
      const place = active.find((p) => g.mode === "all" ? p.id === key : p.side === key)?.place
      if (!s.host) return `<strong>${name}</strong>`
      if (g.mode === "all" && g.tiered)
        return `<label class="bar placing">${name}
      <select name="${key}"><option value="">Kein Gewinn</option>
      ${[1, 2, 3].map((n) => `<option value="${n}" ${correction && place === n ? "selected" : ""}>${n}. Platz · ${[100, 50, 25][n - 1]} %</option>`).join("")}</select></label>`
      return `<label class="select"><input type="${g.mode === "all" ? "checkbox" : "radio"}" name="winner" value="${key}" ${correction && place === 1 && !tiedTeams ? "checked" : ""}>${name}</label>`
    }),
  ) + (correction && g.mode !== "all" ? `
    <label class="select"><input type="radio" name="winner" value="tie" ${tiedTeams ? "checked" : ""}>Unentschieden · beide Teams gewinnen</label>
    <label class="select"><input type="radio" name="winner" value="" ${active.some((p) => p.place === 1) ? "" : "checked"}>Niemand hat gewonnen</label>` : "")
}
function scoringControls(s) {
  const g = s.game,
    last = s.questionNo >= g.questionCount
  const factor =
    g.mode !== "all" && last ? numberField("factor", "Multiplikator", s.factor ?? g.factor, 1, 100) : ""
  if (g.type === "buzzer")
    return `
    ${g.answer ? `<details><summary>Musterlösung anzeigen · am geteilten Bildschirm sichtbar</summary><p>${esc(g.answer)}</p></details>` : ""}
    <div class="inline">${factor}${
      s.buzzerId
        ? '<button class="wrong" data-verdict="wrong">Falsch</button><button class="primary" data-verdict="correct">Richtig</button>'
        : "<button>Ohne Treffer auflösen</button>"
    }</div>`
  return `<div class="inline">${factor}${nextSubmit(last ? "Auswerten" : "Frage auflösen")}</div>`
}
function live(s, me) {
  const manual = s.game.type === "manual"
  return `<section class="panel">
    ${manual ? `<h2>${s.host ? "Wer hat gewonnen?" : "Jetzt spielen"}</h2>${s.game.hasVideo ? "<p>Video gemeinsam am großen Bildschirm ansehen. Danach wählt die Spielleitung die Gewinner. Nicht ausgewählte Personen erhalten keinen Gewinn.</p>" : ""}` : question(s, me)}
    ${
      manual || s.host
        ? `<form id="score" ${manual ? "" : "hidden"}>
    ${manual ? manualChoices(s) : ""}
    ${s.host ? scoringControls(s) : ""}
    </form>`
        : ""
    }</section>`
}
const points = (p) => `<b>${num(p.points)} Pkt.</b>`
const seconds = (ms) => (ms / 1000).toFixed(3).replace(".", ",") + " s"
function answerDetail(g, p) {
  if (!p.answered) return g.type === "buzzer" ? "Nicht gebuzzert" : "Keine Antwort"
  if (g.type === "estimate") return "Tipp " + num(p.reply) + " · Abstand " + num(Math.abs(g.answer - p.reply))
  const value = g.type === "quiz" ? letters[p.reply] : p.reply ? "Richtig" : "Falsch"
  return value + " · " + seconds(p.ms)
}
function result(s) {
  const g = s.game,
    review = s.stage === "review",
    digital = g.type !== "manual"
  const solution = !digital
    ? ""
    : g.type === "quiz"
      ? letters[g.answer] + " · " + esc(g.options[g.answer])
      : g.type === "buzzer"
        ? esc(g.answer)
        : num(g.answer)
  const position = (p) => (review ? p.questionPlace : p.place)
  const sorted = [...s.players].sort(
    (a, b) => (position(a) ?? Infinity) - (position(b) ?? Infinity) || b.gained - a.gained,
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
    ${!sorted.some((p) => position(p) === 1) ? "<p>Niemand hat gewonnen.</p>" : ""}
    ${list(
      sorted.map((p) => {
        const details = []
        if (!p.side) details.push("Ausgesetzt")
        else {
          if (p.side !== "single") details.push(teamName(p.side), p.bid + " Chips")
          if (digital) details.push(answerDetail(g, p))
          if (g.questionCount > 1)
            details.push(
              g.type === "estimate"
                ? p.hits + " Tipps · Platzsumme " + p.metric
                : p.hits + " Treffer · " + seconds(p.metric * 1000),
            )
          if (!review && g.questionCount > 1 && p.questionPlace)
            details.push("Letzte Frage · Platz " + p.questionPlace)
        }
        return `${position(p) ? `<b class="index">${position(p)}.</b>` : ""}
          <div class="grow">${playerBadge(p)}<small>${details.join(" · ")}</small></div>
          ${position(p) === 1 ? icon("host") : ""}${review ? "" : `<strong class="${p.gained ? "gold" : ""}">+${num(p.gained)} Pkt.</strong>`}`
      }),
    )}
    ${s.host ? `<div class="actions">${!review ? button("correctResult", "Gewinner ändern") : ""}${review ? primary("nextQuestion", "Nächste Frage") : primary("standings", "Zum Zwischenstand")}</div>` : ""}</section>`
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
        ${delta && !final ? tag((delta > 0 ? "↑ " : "↓ ") + Math.abs(delta)) : ""}</div>${wallet(p)}${points(p)}
        ${s.host && !final ? tool("adjust", "Spielstand korrigieren", "edit", p.id) : ""}`
        }),
      )}
      ${s.host && !final ? `<div class="actions">${s.num < s.count ? button("finish", "Früher beenden") + primary("next", "Nächstes Spiel") : primary("finish", "Siegerehrung")}</div>` : ""}
      ${s.host && !final ? `<div class="actions">${button("correctResult", "Gewinner ändern")}${button("restart", "Spiel neu starten", "quiet")}</div>` : ""}
      ${final && !tv ? '<a class="button" href="./">Zur Startseite</a>' : ""}
    </section>`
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
    live,
    review: result,
    result,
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
