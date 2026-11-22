"use strict";

const storageKey = "spielabend-scoreboard-v1";
const maxScore = 999_999_999;
const colors = ["#dcfa76", "#b796ff", "#83bbff", "#f5a3d5", "#75dfcc", "#ffc78b"];
const numbers = new Intl.NumberFormat("de-DE");
const compactNumbers = new Intl.NumberFormat("de-DE", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const byId = (id) => document.getElementById(id);
const chart = byId("chart");
const rows = byId("player-rows");
const announcement = byId("announcement");
const playerDialog = byId("player-dialog");
const nameInput = byId("player-name");
const pointsDialog = byId("points-dialog");
const pointsAmount = byId("points-amount");
const pointsError = byId("points-error");
const confirmDialog = byId("confirm-dialog");
const fullscreen = byId("fullscreen");

let state = load();
let adjustedPlayer;
let confirmAction;
let presentationFallback = false;

function exampleRound() {
  return {
    example: true,
    players: [
      { id: 0, name: "Mia", score: 84 },
      { id: 1, name: "Alex", score: 68 },
      { id: 2, name: "Sam", score: 54 },
      { id: 3, name: "Jules", score: 41 },
      { id: 4, name: "Robin", score: 27 },
    ],
  };
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.players)) return saved;
  } catch {
    // The scoreboard can still be used with storage disabled.
  }
  return exampleRound();
}

function save() {
  let stored = false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    stored = true;
  } catch {
    // Keep edits in memory if the browser refuses to store them.
  }
  byId("save-indicator").classList.toggle("unsaved", !stored);
  byId("save-text").textContent = stored ? "Lokal gespeichert" : "Lokales Speichern nicht verfügbar";
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function accent(player) {
  return colors[player.id % colors.length];
}

function formatChartNumber(value) {
  return Math.abs(value) >= 10_000 ? compactNumbers.format(value) : numbers.format(value);
}

function chartScale(players) {
  let lowest = 0;
  let highest = 0;
  for (const { score } of players) {
    lowest = Math.min(lowest, score);
    highest = Math.max(highest, score);
  }
  const roughStep = Math.max(1, (highest - lowest) / 4);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const factor = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= roughStep);
  const step = Math.ceil(factor * magnitude);
  const minimum = Math.floor(lowest / step) * step;
  const maximum = Math.max(step + minimum, Math.ceil(highest / step) * step);
  const position = (value) => 100 * (maximum - value) / (maximum - minimum);
  return { minimum, maximum, step, position };
}

function renderChart(players) {
  chart.replaceChildren();
  if (!players.length) {
    chart.removeAttribute("role");
    chart.removeAttribute("aria-label");
    const empty = element("div", "chart-empty");
    const icon = document.querySelector(".chart-panel .section-icon").cloneNode(true);
    empty.append(icon, element("strong", "", "Noch keine Spieler"), element("p", "", "Füge Spieler hinzu, um zu starten."));
    chart.append(empty);
    return;
  }

  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", "Säulendiagramm. " + players.map(({ name, score }) =>
    `${name}: ${numbers.format(score)} Punkte`).join(", "));

  const { minimum, maximum, step, position } = chartScale(players);
  const plot = element("div", "chart-plot");
  const axis = element("div", "axis");
  const scroll = element("div", "chart-scroll");
  const content = element("div", "chart-content");
  const grid = element("div", "grid-lines");
  const columns = element("div", "columns");
  content.style.setProperty("--players", players.length);
  for (let score = maximum; score >= minimum; score -= step) {
    const tick = element("span", "tick-label", formatChartNumber(score));
    const line = element("span", score === 0 ? "grid-line zero" : "grid-line");
    const top = `${position(score)}%`;
    tick.style.setProperty("--position", top);
    line.style.setProperty("--position", top);
    axis.append(tick);
    grid.append(line);
  }
  for (const player of players) {
    const column = element("div", "column");
    const track = element("div", "bar-track");
    const valuePosition = position(player.score);
    const zero = position(0);
    const height = Math.abs(zero - valuePosition);
    column.style.setProperty("--accent", accent(player));
    if (player.score !== 0) {
      const bar = element("span", player.score < 0 ? "bar negative" : "bar");
      bar.style.setProperty("--bar-top", `${Math.min(zero, valuePosition)}%`);
      bar.style.setProperty("--bar-height", `${height}%`);
      track.append(bar);
    }
    const value = element("span", "column-value", formatChartNumber(player.score));
    if (player.score < 0) {
      if (valuePosition > 91 && height >= 9) value.classList.add("inside");
      else if (valuePosition <= 91) value.classList.add("below");
    }
    value.style.setProperty("--value-position", `${valuePosition}%`);
    value.title = numbers.format(player.score);
    track.append(value);
    const name = element("span", "column-name", player.name);
    name.title = player.name;
    column.append(track, name);
    columns.append(column);
  }
  content.append(grid, columns);
  scroll.append(content);
  plot.append(axis, scroll);
  chart.append(plot);
}

function renderRows(ranks) {
  const focused = document.activeElement.closest("#player-rows button");
  const focusedId = focused?.closest("tr").dataset.playerId;
  const template = byId("player-row");
  const fragment = document.createDocumentFragment();

  for (const player of state.players) {
    const rank = ranks.get(player.id);
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.playerId = player.id;
    row.dataset.rank = rank;
    row.style.setProperty("--accent", accent(player));
    row.querySelector(".rank-badge").textContent = rank;
    row.querySelector(".avatar").textContent = Array.from(player.name)[0].toLocaleUpperCase("de-DE");
    const name = row.querySelector(".player-name");
    name.textContent = player.name;
    name.title = player.name;
    row.querySelector(".point-total").textContent = numbers.format(player.score);

    const labels = {
      adjust: `Punkte für ${player.name} ändern. Aktuell: ${numbers.format(player.score)}`,
      subtract: `Einen Punkt von ${player.name} abziehen`,
      add: `${player.name} einen Punkt geben`,
      remove: `${player.name} entfernen`,
    };
    for (const button of row.querySelectorAll("button")) {
      button.setAttribute("aria-label", labels[button.dataset.action]);
      button.title = labels[button.dataset.action];
    }
    fragment.append(row);
  }
  rows.replaceChildren(fragment);
  if (focused) focusPlayerAction(focusedId, focused.dataset.action);
}

function render() {
  const players = [...state.players].sort((first, second) => second.score - first.score);
  const count = players.length;
  byId("player-count").textContent = `${count} Spieler`;
  byId("restart").disabled = count === 0;
  byId("standings-table").hidden = count === 0;
  byId("table-empty").hidden = count > 0;
  byId("round-description").textContent = state.example
    ? "Beispielrunde · Starte mit „Neue Runde“"
    : "Spielstand für euren Minigame-Abend";

  const first = players[0];
  byId("leader").hidden = !first;
  if (first) {
    const tied = players.filter((player) => player.score === first.score).length;
    const label = tied > 1 ? `${tied} Spieler gleichauf` : `${first.name} führt`;
    byId("leader-text").textContent = label;
    byId("leader").title = label;
  }
  renderChart(players);
  const ranks = new Map();
  let rank = 0;
  players.forEach((player, index) => {
    if (player.score !== players[index - 1]?.score) rank = index + 1;
    ranks.set(player.id, rank);
  });
  renderRows(ranks);
}

function commit(message) {
  save();
  render();
  announcement.textContent = message;
}

function focusPlayerAction(id, action) {
  rows.querySelector(`[data-player-id="${id}"] [data-action="${action}"]`)?.focus({ preventScroll: true });
}

function changeScore(player, difference) {
  const score = player.score + difference;
  if (Math.abs(score) > maxScore) return false;
  player.score = score;
  commit(`${player.name} hat jetzt ${numbers.format(score)} Punkte.`);
  return true;
}

function askConfirmation(title, description, label, action) {
  byId("confirm-title").textContent = title;
  byId("confirm-description").textContent = description;
  byId("confirm-action").textContent = label;
  confirmAction = action;
  confirmDialog.showModal();
}

byId("add-player").addEventListener("click", () => {
  nameInput.value = "";
  nameInput.setCustomValidity("");
  playerDialog.showModal();
});

nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
byId("save-player").addEventListener("click", () => {
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.setCustomValidity("Bitte gib einen Namen ein.");
    nameInput.reportValidity();
    return;
  }
  const id = state.players.reduce((largest, player) => Math.max(largest, player.id), -1) + 1;
  state.players.push({ id, name, score: 0 });
  playerDialog.close();
  commit(`${name} wurde hinzugefügt.`);
});

rows.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const id = Number(button.closest("tr").dataset.playerId);
  const player = state.players.find((entry) => entry.id === id);
  switch (button.dataset.action) {
    case "add":
    case "subtract": {
      const delta = button.dataset.action === "add" ? 1 : -1;
      if (!changeScore(player, delta)) announcement.textContent = "Die Punktegrenze ist erreicht.";
      break;
    }
    case "adjust":
      adjustedPlayer = player;
      pointsAmount.value = "1";
      pointsError.hidden = true;
      byId("points-player").textContent = `${player.name} · ${numbers.format(player.score)} Punkte`;
      pointsDialog.showModal();
      pointsAmount.select();
      break;
    case "remove":
      askConfirmation("Spieler entfernen?", `„${player.name}“ und der Punktestand werden gelöscht.`, "Entfernen", () => {
        state.players = state.players.filter((entry) => entry.id !== id);
        commit(`${player.name} wurde entfernt.`);
        byId("add-player").focus();
      });
      break;
  }
});

function applyPoints(direction) {
  if (!pointsAmount.reportValidity()) return;
  const delta = pointsAmount.valueAsNumber * direction;
  if (Math.abs(adjustedPlayer.score + delta) > maxScore) {
    pointsError.textContent = `Der Punktestand darf höchstens ${numbers.format(maxScore)} Punkte im Plus oder Minus betragen.`;
    pointsError.hidden = false;
    return;
  }
  pointsDialog.close();
  changeScore(adjustedPlayer, delta);
  focusPlayerAction(adjustedPlayer.id, "adjust");
}

byId("subtract-points").addEventListener("click", () => applyPoints(-1));
byId("add-points").addEventListener("click", () => applyPoints(1));

for (const [input, buttonId] of [[nameInput, "save-player"], [pointsAmount, "add-points"]]) {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) byId(buttonId).click();
  });
}

byId("restart").addEventListener("click", () => {
  askConfirmation("Neue Runde starten?", "Alle Spieler und Punkte dieser Runde werden gelöscht.", "Runde starten", () => {
    state = { example: false, players: [] };
    commit("Eine neue Runde wurde gestartet.");
    byId("add-player").focus();
  });
});

byId("confirm-action").addEventListener("click", () => {
  confirmDialog.close();
  confirmAction();
});

for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

function updatePresentation() {
  const active = Boolean(document.fullscreenElement) || presentationFallback;
  document.body.classList.toggle("presentation", active);
  fullscreen.querySelector("use").setAttribute("href", active ? "#i-collapse" : "#i-expand");
  fullscreen.querySelector("span").textContent = active ? "Vollbild beenden" : "Vollbild";
}

fullscreen.addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else if (presentationFallback) {
    presentationFallback = false;
  } else {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      presentationFallback = true;
    }
  }
  updatePresentation();
});

document.addEventListener("fullscreenchange", updatePresentation);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && presentationFallback) {
    presentationFallback = false;
    updatePresentation();
  }
});

save();
render();
