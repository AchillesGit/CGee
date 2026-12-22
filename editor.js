import { esc, icon, button, tool, field, numberField, nextSubmit, letters, labelType } from "./views.js"
import { templates, defaultPrizes, defaultSoundtracks } from "./games.js"
import { youtubeId } from "./soundtracks.js"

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
  if (input.type !== "file" || !input.files.length) return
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

export function editShow(plan) {
  modal(
    "Show anpassen",
    "settings",
    field("title", "Showtitel", plan.title, 'required maxlength="60"') +
      picture(plan.image, "Titelbild") +
      numberField("chips", "Startchips pro Person", plan.chips, 1, 99999) +
      "<h2>Soundtracks</h2><p>Ton nur am Vorführgerät einschalten. Das Intro läuft bei der ersten Spielankündigung, die Spielmusik nach jeder Vorstellung. Leeres Feld deaktiviert den jeweiligen Track.</p>" +
      field("introTrack", "Intro · YouTube-Link", (plan.soundtracks ?? defaultSoundtracks).intro, 'type="url" maxlength="500" placeholder="https://youtu.be/…"') +
      field("gameTrack", "Nach der Spielvorstellung · YouTube-Link", (plan.soundtracks ?? defaultSoundtracks).game, 'type="url" maxlength="500" placeholder="https://youtu.be/…"') +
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
}
export function readShow(form) {
  const soundtracks = { intro: form.elements.introTrack.value.trim(), game: form.elements.gameTrack.value.trim() }
  if (Object.values(soundtracks).some((link) => link && !youtubeId(link)))
    throw new Error("Bitte gültige YouTube-Videolinks eingeben oder das Musikfeld leer lassen.")
  return {
    soundtracks,
    title: form.elements.title.value.trim(),
    image: readPicture(form),
    chips: Number(form.elements.chips.value),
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
  return `<div class="edit-card question-card">
    <div class="bar"><strong></strong>${tool("delete-question", "Frage entfernen", "close", "")}</div>
    <label>Fragetext<textarea name="question" rows="2" required maxlength="500">${esc(q.question)}</textarea></label>
    ${picture(q.image, "Fragebild")}
    ${answer}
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

dialog.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-act]")
  if (!btn) return
  const act = btn.dataset.act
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
    dialog.querySelector("#game-fields").innerHTML = `
      ${field("title", "Spielname", g.title, 'required maxlength="80"')}
      <label>Kurzregeln<textarea name="rules" rows="2" maxlength="1000">${esc(g.rules)}</textarea></label>
      ${picture(g.image, "Spielbild")}
      <div class="pair">
        <label>Modus<select name="mode">${options({ teams: "Zwei Teams", solo: "Einer gegen alle", all: "Alle gegen alle" }, g.mode)}</select></label>
        ${numberField("size", "Personen je Team", g.size, 1, 20)}
      </div>
      <div class="pair stakes">${numberField("base", "Grundpunkte", g.base, 0, 999)}${numberField("factor", "Multiplikator", g.factor, 1, 100)}</div>
      ${numberField("prize", "Gewinn in Punkten", g.prize, 1, 99999)}
      <small id="score-hint"></small>
      <div class="tiers">
        <label class="select"><input type="checkbox" name="tiered" ${g.tiered ? "checked" : ""}>Gewinn abstufen</label>
        <small id="tier-hint"></small>
      </div>
      ${
        g.type === "manual"
          ? ""
          : `<div id="questions">${g.questions.map((q) => questionCard(g.type, q)).join("")}</div>
        ${button("add-question", icon("plus") + "Frage hinzufügen", "secondary")}`
      }`
    const els = form.elements
    els.mode.onchange = () => {
      const all = els.mode.value === "all"
      for (const field of [els.size, els.base, els.factor, els.prize]) {
        field.disabled = field === els.size ? els.mode.value !== "teams" : field === els.prize ? !all : all
        field.parentElement.hidden = field.disabled
      }
      form.querySelector(".stakes").hidden = all
      form.querySelector("#score-hint").textContent = all
        ? "Alle spielen ohne Einsatz um den festen Gewinn."
        : "Ein Einsatz für das ganze Spiel. Gewinn = Grundpunkte + eigener Einsatz × Multiplikator."
      form.querySelector("#tier-hint").textContent = all
        ? "Platz 1 · 100 % / Platz 2 · 50 % / Platz 3 · 25 %"
        : "Erstes Team · 100 % / Zweites Team · 50 %"
    }
    els.mode.onchange()
    if (g.type !== "manual") numberQuestions()
  }
  fields(game)
  form.elements.type.onchange = (e) => fields(templates[e.target.value])
}

export function readGame(form) {
  const els = form.elements
  const g = {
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
  if (g.type !== "manual") {
    g.questions = [...form.querySelectorAll(".question-card")].map((card) => {
      const answer = card.querySelector('[name="answer"]').value
      const q = {
        question: card.querySelector("textarea").value.trim(),
        image: readPicture(card),
        answer: g.type === "buzzer" ? answer.trim() : Number(answer),
      }
      if (g.type === "quiz")
        q.options = [...card.querySelectorAll('[name="option"]')].map((o) => o.value.trim())
      return q
    })
  }
  return g
}
