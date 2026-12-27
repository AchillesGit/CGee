import { esc, icon, button, tool, field, numberField, nextSubmit, letters, labelType } from "./views.js"
import { templates, defaultPrizes } from "./games.js"
import { saveMedia, listMedia, deleteMedia } from "./media-store.js"

let editingGame
const dialog = document.querySelector("#editor")
const options = (set, pick) =>
  Object.entries(set)
    .map(([value, text]) => `<option value="${value}" ${value == pick ? "selected" : ""}>${text}</option>`)
    .join("")

export function modal(title, id, body) {
  dialog.innerHTML = `<form id="${id}">
    <div class="bar"><h2>${title}</h2>${tool("dismiss", "Schließen", "close", "")}</div>
    ${body}<p id="form-error" role="alert"></p>${nextSubmit("Speichern")}</form>`
  dialog.showModal()
  dialog.scrollTop = 0
}

const isUpload = (src) => src?.startsWith("data:image/jpeg;base64,")
function picture(src = "", label = "Bild") {
  return `<div class="picture">
    <div class="upload" ${isUpload(src) ? "" : "hidden"}>
      <img ${isUpload(src) ? `src="${esc(src)}"` : ""} alt="${label}">
      ${button("clear-image", "Entfernen", "quiet")}
    </div>
    <div class="image-input" ${isUpload(src) ? "hidden" : ""}>
      <label>${label} (optional)<input class="link" maxlength="500" pattern="(https://|([.]/)?assets/).*" value="${isUpload(src) ? "" : esc(src)}" placeholder="https://… oder assets/…"></label>
      <label class="button">${icon("plus")} Datei wählen<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label="${label} hochladen"></label>
    </div>
    <small>PNG oder JPEG direkt vom Gerät auswählen. Wird automatisch verkleinert.</small>
    <small role="alert"></small>
  </div>`
}
function readPicture(container) {
  return (
    container.querySelector(".picture img").getAttribute("src") ||
    container.querySelector(".link").value.trim()
  )
}

// Resize on the device so uploads work offline and are part of the reusable plan.
async function compress(file) {
  if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) throw new Error()
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    for (const width of [1200, 900, 640, 480]) {
      const ratio = Math.min(1, width / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
      ctx.fillStyle = "#fff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const src = canvas.toDataURL("image/jpeg", 0.8)
      if (src.length <= 180000) return src
    }
    throw new Error()
  } finally {
    bitmap.close()
  }
}
dialog.addEventListener("change", async (event) => {
  const input = event.target
  if (input.type !== "file" || !input.files.length || !input.closest(".picture")) return
  const box = input.closest(".picture")
  const feedback = box.querySelector('small[role="alert"]')
  const form = input.form
  input.disabled = true
  form.querySelector(".primary").disabled = true
  feedback.textContent = "Bild wird vorbereitet …"
  try {
    box.querySelector("img").src = await compress(input.files[0])
    box.querySelector(".link").value = ""
    box.querySelector(".image-input").hidden = true
    box.querySelector(".upload").hidden = false
    feedback.textContent = ""
  } catch {
    feedback.textContent = "Bild nicht lesbar. Bitte wähle JPG, PNG, WebP oder AVIF."
  } finally {
    input.value = ""
    input.disabled = false
    form.querySelector(".primary").disabled = !!form.querySelector('input[type="file"]:disabled')
  }
})

function mediaField(ref, kind, label, multiple = false) {
  const refs = ref ? [ref] : []
  return `<div class="media-field" data-kind="${kind}" data-refs="${esc(JSON.stringify(refs))}">
    <label>${label}<input type="file" accept="video/mp4,video/webm" ${multiple ? "multiple" : ""}></label>
    <span class="media-names">${refs.map((r) => esc(r.name)).join(", ") || "Keine Datei ausgewählt"}</span>
    ${button("clear-media", "Auswahl entfernen", "quiet")}
    <small>MP4 oder WebM, bis 200 MB pro Video. Jede Datei wird ein eigenes Spiel.</small>
    <small>Videos sind nur auf diesem Gerät und in diesem Browser verfügbar.</small>
    <small role="alert"></small>
  </div>`
}
function mediaRefs(box) { return JSON.parse(box?.dataset.refs || "[]") }
dialog.addEventListener("change", async (event) => {
  const input = event.target
  const box = input.closest(".media-field")
  if (!box || input.type !== "file" || !input.files.length) return
  const form = input.form, feedback = box.querySelector('[role="alert"]')
  input.disabled = true
  form.querySelector(".primary").disabled = true
  feedback.textContent = "Wird lokal gespeichert …"
  const refs = []
  try {
    for (const file of input.files) refs.push(await saveMedia(file, box.dataset.kind))
    box.dataset.refs = JSON.stringify(refs)
    if (box.dataset.kind === "video" && form.elements.rules.value === templates.manual.rules) {
      form.elements.rules.value = "Schaut euch das Video gemeinsam an. Wer nicht lacht, gewinnt. Die Spielleitung wählt anschließend die Gewinner aus."
      if (form.elements.title.value === templates.manual.title) form.elements.title.value = "Nicht lachen"
      form.elements.mode.value = "all"
      form.elements.mode.onchange()
    }
    box.querySelector(".media-names").textContent = refs.map((r) => `${r.name} (${(r.size / 1024 ** 2).toFixed(1)} MB)`).join(", ")
    feedback.textContent = "Lokal gespeichert. Kein Upload."
    form.querySelector("#form-error").textContent = ""
  } catch (e) {
    // Keep successfully stored files selectable if a later file fails.
    if (refs.length) {
      box.dataset.refs = JSON.stringify(refs)
      box.querySelector(".media-names").textContent = refs.map((r) => r.name).join(", ")
    }
    feedback.textContent = e.message
  } finally {
    input.value = ""
    input.disabled = false
    form.querySelector(".primary").disabled = !!form.querySelector('input[type="file"]:disabled')
  }
})

export function editShow(plan) {
  modal(
    "Show anpassen",
    "settings",
    field("title", "Showtitel", plan.title, 'required maxlength="60"') +
      picture(plan.image, "Titelbild") +
      numberField("chips", "Startchips pro Person", plan.chips, 1, 99999) +
      `<details><summary>Lokale Medien verwalten</summary><p>Dateien bleiben auf diesem Gerät. Löschen betrifft auch andere Spielpläne, die dieselbe Datei verwenden.</p><div id="stored-media"></div></details>` +
      numberField("minBid", "Mindestgebot", plan.minBid ?? 0, 0, 99999) +
      numberField("maxBid", "Maximalgebot", plan.maxBid ?? 99999, 1, 99999) +
      `<label class="select"><input type="checkbox" name="freeChip" ${plan.freeChip !== false ? "checked" : ""}>Freichip bei leerem Guthaben</label>` +
      field("hostNames", "Spielleitung (zwei Namen, mit Komma trennen)", (plan.hostNames ?? ["Spielleitung", "Spielleitung 2"]).join(", "), 'required') +
      "<h2>Preise für die Siegerehrung</h2>" +
      (plan.prizes ?? defaultPrizes)
        .map(
          (p, i) => `<div class="edit-card prize">
      ${field("prize", "Platz " + (i + 1), p.title, 'maxlength="120" placeholder="Kein Preis"')}
      ${picture(p.image, "Preisbild")}
    </div>`,
        )
        .join(""),
  )
  showStoredMedia()
}
async function showStoredMedia() {
  const list = dialog.querySelector("#stored-media")
  if (!list) return
  try {
    const refs = await listMedia()
    if (!list.isConnected) return
    list.innerHTML = refs.map((ref) => `<div class="line"><span>${esc(ref.name)} · ${(ref.size / 1024 ** 2).toFixed(1)} MB</span>${button("delete-media", "Datei löschen", "quiet", `data-id="${esc(ref.id)}"`)}</div>`).join("") || "Keine lokalen Medien gespeichert."
  } catch (e) { list.textContent = e.message }
}
export function readShow(form) {
  return {
    title: form.elements.title.value.trim(),
    image: readPicture(form),
    chips: Number(form.elements.chips.value),
    minBid: Number(form.elements.minBid.value),
    maxBid: Number(form.elements.maxBid.value),
    freeChip: form.elements.freeChip.checked,
    hostNames: form.elements.hostNames.value.split(",").map((n) => n.trim()),
    prizes: [...form.querySelectorAll(".prize")].map((card) => ({
      title: card.querySelector('[name="prize"]').value.trim(),
      image: readPicture(card),
    })),
  }
}

function questionCard(type, q = {}) {
  const answer =
    type === "quiz"
      ? `<div class="pair">${(q.options ?? ["", "", "", ""]).map((o, j) => field("option", letters[j], o, 'required maxlength="150"')).join("")}</div>
       <label>Richtige Antwort<select name="answer">${options(letters, q.answer ?? 0)}</select></label>`
      : type === "estimate"
        ? field(
            "answer",
            "Lösung",
            q.answer,
            'type="number" step="any" min="-1000000000000" max="1000000000000" required',
          )
        : field("answer", "Musterlösung (optional)", q.answer, 'maxlength="500"')
  return `<div class="edit-card question-card" data-format="${esc(q.format)}">
    <div class="bar"><strong></strong>${tool("delete-question", "Frage entfernen", "close", "")}</div>
    <label>Fragetext<textarea name="question" rows="2" required maxlength="500">${esc(q.question)}</textarea></label>
    <div class="question-image">${picture(q.image, "Fragebild")}</div>
    ${answer}
    <div class="answer-image">${picture(q.answerImage, "Antwortbild")}</div>
    <small>Das Antwortbild erscheint erst bei der Auflösung. Die Lösung oben wird weiterhin für die Wertung benötigt.</small>
  </div>`
}
function numberQuestions() {
  const cards = dialog.querySelectorAll(".question-card")
  cards.forEach((card, i) => {
    card.querySelector("strong").textContent = "Frage " + (i + 1)
    card.querySelector("button").hidden = cards.length === 1
  })
  dialog.querySelector('[data-act="add-question"]').disabled = cards.length >= 100
}

dialog.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-act]")
  if (!btn) return
  const act = btn.dataset.act
  if (act === "delete-media") {
    if (!confirm("Diese Datei dauerhaft von diesem Gerät löschen? Betroffene Spielpläne benötigen danach die Originaldatei erneut.")) return
    try { await deleteMedia(btn.dataset.id); await showStoredMedia() }
    catch (e) { dialog.querySelector("#form-error").textContent = e.message }
    return
  }
  if (act === "clear-media") {
    const box = btn.closest(".media-field")
    box.dataset.refs = "[]"
    box.querySelector(".media-names").textContent = "Keine Datei ausgewählt"
    return
  }
  if (act === "dismiss") return dialog.close()
  if (act === "clear-image") {
    const box = btn.closest(".picture")
    box.querySelector("img").removeAttribute("src")
    box.querySelector(".upload").hidden = true
    box.querySelector(".image-input").hidden = false
  }
  if (act === "add-question") {
    const cards = dialog.querySelector("#questions")
    cards.insertAdjacentHTML("beforeend", questionCard(btn.form.elements.type.value))
    numberQuestions()
    cards.lastElementChild.querySelector("textarea").focus()
  }
  if (act === "delete-question") {
    btn.closest(".question-card").remove()
    numberQuestions()
  }
})

export function editGame(plan, index) {
  const game = plan.games[index] ?? templates.manual
  modal(
    index === plan.games.length ? "Spiel hinzufügen" : "Spiel bearbeiten",
    "game-form",
    `
    <input type="hidden" name="index" value="${index}">
    <label>Spieltyp<select name="type">${options(labelType, game.type)}</select></label>
    <div id="game-fields"></div>`,
  )
  const form = dialog.querySelector("form")
  function fields(g) {
    editingGame = structuredClone(g)
    dialog.querySelector("#game-fields").innerHTML = `
      ${field("title", "Spielname", g.title, 'required maxlength="80"')}
      <label>Kurzregeln<textarea name="rules" rows="2" maxlength="1000">${esc(g.rules)}</textarea></label>
      ${picture(g.image, "Spielbild")}
      ${g.type === "manual" ? `<div data-media="video">${mediaField(g.video, "video", "Spielvideos (optional)", true)}</div>` : ""}
      <div class="pair">
        <label>Modus<select name="mode">${options({ teams: "Zwei Teams", solo: "Einer gegen alle", all: "Alle gegen alle", entrants: "Einzelne Startplätze nach Gebot" }, g.mode)}</select></label>
        ${numberField("size", "Personen je Team / einzelne Startplätze", g.size, 1, 20)}
      </div>
      <label class="select"><input type="checkbox" name="fixed" ${g.fixed ? "checked" : ""}>Feste Siegpunkte, unabhängig vom Einsatz</label>
      <div class="pair stakes">${numberField("base", "Grundpunkte", g.base, 0, 999)}${numberField("factor", "Multiplikator", g.factor, 1, 100)}</div>
      ${numberField("prize", "Gewinn in Punkten", g.prize, 1, 99999)}
      <small id="score-hint"></small>
      ${g.podium ? g.podium.map((n, i) => numberField("podium" + i, "Siegpunkte Platz " + (i + 1), n, 0, 99999)).join("") : ""}
      ${g.tieQuestions ? `<h3>Stechfragen</h3>${g.tieQuestions.map((q) => `<div class="tie-card">${field("tieQuestion", "Stechfrage", q.question, 'required maxlength="500"')}${field("tieAnswer", "Lösung", q.answer, 'required type="number" step="any"')}</div>`).join("")}` : ""}
      ${g.target ? numberField("target", "Zum Sieg nötige Treffer", g.target, 1, 1000) : ""}
      ${g.regularCount ? numberField("regularCount", "Reguläre Fragen / Songs vor Backup", g.regularCount, 1, g.questions.length) : ""}
      ${g.type === "jury" && !g.dynamicCandidates ? field("candidates", "Namensauswahl (mit Komma trennen)", g.candidates.join(", "), "required") : ""}
      ${g.dynamicCandidates ? "<p>Namensauswahl: automatisch alle angemeldeten Spieler und beide Spielleiter.</p>" : ""}
      <label>Notizen nur für die Spielleitung<textarea name="hostNotes" rows="3">${esc(g.hostNotes)}</textarea></label>
      ${g.backup ? `<label>Backup-Fragen (eine pro Zeile)<textarea name="backup" rows="3">${esc(g.backup.join("\n"))}</textarea></label>` : ""}
      <div class="tiers">
        <label class="select"><input type="checkbox" name="tiered" ${g.tiered ? "checked" : ""}>Gewinn abstufen</label>
        <small id="tier-hint"></small>
      </div>
      ${
        ["manual", "objects", "laughter"].includes(g.type)
          ? ""
          : `<div id="questions">${g.questions.map((q) => questionCard(g.type, q)).join("")}</div>
        ${button("add-question", icon("plus") + "Frage hinzufügen", "secondary")}`
      }`
    const els = form.elements
    els.mode.onchange = () => {
      const all = els.mode.value === "all"
      const fixed = all || els.fixed.checked
      for (const field of [els.size, els.base, els.factor, els.prize]) {
        field.disabled = field === els.size ? !["teams", "entrants"].includes(els.mode.value) : field === els.prize ? !fixed : fixed
        field.parentElement.hidden = field.disabled
      }
      form.querySelector(".stakes").hidden = fixed
      form.querySelector("#score-hint").textContent = all
        ? "Alle spielen ohne Einsatz um den festen Gewinn."
        : fixed ? "Gebote vergeben Startplätze. Gewinner erhalten die festen Siegpunkte."
        : "Ein Einsatz für das ganze Spiel. Gewinn = Grundpunkte + eigener Einsatz × Multiplikator."
      form.querySelector("#tier-hint").textContent = all
        ? "Platz 1 · 100 % / Platz 2 · 50 % / Platz 3 · 25 %"
        : "Erstes Team · 100 % / Zweites Team · 50 %"
    }
    els.fixed.onchange = els.mode.onchange
    els.mode.onchange()
    if (!["manual", "objects", "laughter"].includes(g.type)) numberQuestions()
  }
  fields(game)
  form.elements.type.onchange = (e) => fields(templates[e.target.value])
}

export function readGame(form) {
  const els = form.elements
  const g = {
    ...editingGame,
    fixed: els.fixed.checked,
    hostNotes: els.hostNotes.value.trim(),
    music: "off",
    audio: "",
    type: els.type.value,
    mode: els.mode.value,
    title: els.title.value.trim(),
    rules: els.rules.value,
    image: readPicture(form),
    size: Number(els.size.value || 1),
    base: Number(els.base.value || 0),
    factor: Number(els.factor.value || 2),
    prize: Number(els.prize.value || 20),
    tiered: els.tiered.checked,
  }
  if (els.target) g.target = Number(els.target.value)
  if (els.regularCount) g.regularCount = Number(els.regularCount.value)
  if (els.candidates) g.candidates = els.candidates.value.split(",").map((n) => n.trim())
  if (els.backup) g.backup = els.backup.value.split("\n").filter(Boolean)
  if (g.tieQuestions) g.tieQuestions = [...form.querySelectorAll(".tie-card")].map((card) => ({question: card.querySelector('[name="tieQuestion"]').value.trim(), answer: Number(card.querySelector('[name="tieAnswer"]').value)}))
  if (g.podium) g.podium = [0, 1, 2].map((i) => Number(els["podium" + i].value))
  if (!["manual", "objects", "laughter"].includes(g.type)) {
    g.questions = [...form.querySelectorAll(".question-card")].map((card) => {
      const answer = card.querySelector('[name="answer"]').value
      const q = {
        ...(card.dataset.format ? { format: card.dataset.format } : {}),
        question: card.querySelector("textarea").value.trim(),
        image: readPicture(card.querySelector(".question-image")),
        answerImage: readPicture(card.querySelector(".answer-image")),
        answer: ["buzzer", "jury"].includes(g.type) ? answer.trim() : Number(answer),
      }
      if (g.type === "quiz")
        q.options = [...card.querySelectorAll('[name="option"]')].map((o) => o.value.trim())
      return q
    })
  }
  const videos = g.type === "manual" ? mediaRefs(form.querySelector('[data-media="video"] .media-field')) : []
  return videos.length ? videos.map((video, i) => ({
    ...g, video, music: "off", audio: "",
    title: videos.length > 1 ? g.title.slice(0, 65) + " · Video " + (i + 1) : g.title,
  })) : [g]
}
