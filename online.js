import { supabaseUrl, supabasePublishableKey } from "./online-config.js";

const byId = (id) => document.getElementById(id);
const entry = byId("entry");
const room = byId("room");
const codeInput = byId("room-code");
const createButton = byId("create-room");
const joinForm = byId("join-form");
const startForm = byId("start-form");
const stakeForm = byId("stake-form");
const passButton = byId("pass-missing");
const scoreButton = byId("score");
const errorMessage = byId("error");
const copyButton = byId("copy-link");
const mutationButtons = [createButton, joinForm.querySelector("button"), startForm.querySelector("button"),
  stakeForm.querySelector("button"), passButton, scoreButton];
const numbers = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 12 });

const link = new URL(location.href);
const requestedCode = (link.searchParams.get("raum") ?? "").trim().toUpperCase();
if (/^[0-9A-F]{8}$/.test(requestedCode)) codeInput.value = requestedCode;

let client;
let current;
let previousSnapshot;
let busy = false;
let polling = false;
let refreshVersion = 0;

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

async function call(action, args) {
  const { data, error } = await client.rpc("spielabend_" + action, args);
  if (error) {
    if (error.code === "PGRST202" || error.code === "42501") {
      throw new Error("Die Online-Datenbank ist noch nicht vollständig eingerichtet.");
    }
    throw new Error(error.code === "P0001" ? error.message : "Die Verbindung zum Spielraum ist fehlgeschlagen.");
  }
  return data;
}

async function ensureSession() {
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error("Deine Spielsitzung konnte nicht geladen werden.");
  if (data.session) return;
  const result = await client.auth.signInAnonymously();
  if (result.error) {
    if (result.error.code === "anonymous_provider_disabled") {
      throw new Error("Anonyme Anmeldung ist für diesen Spielabend noch deaktiviert.");
    }
    throw new Error("Die Anmeldung ist fehlgeschlagen. Versuch es gleich noch einmal.");
  }
}

async function act(action) {
  if (busy) return;
  busy = true;
  refreshVersion += 1;
  for (const button of mutationButtons) button.disabled = true;
  delete errorMessage.dataset.connection;
  showError("");
  try {
    await action();
  } catch (error) {
    showError(error.message);
  } finally {
    busy = false;
    for (const button of mutationButtons) button.disabled = false;
  }
}

function handleForm(form, action) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void act(action);
  });
}

function roomLink(code) {
  const url = new URL(location.href);
  url.searchParams.set("raum", code);
  return url;
}

function renderRanking(players, round) {
  const ranking = byId("ranking");
  const rows = players.map((player) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const total = document.createElement("span");
    name.className = "name";
    name.textContent = player.name + (player.mine ? " (du)" : "");
    total.className = "total";
    total.textContent = numbers.format(player.points) + " Punkte";
    row.append(name, total);
    if (!round) return row;

    const detail = document.createElement("span");
    detail.className = "detail";
    if (round.status === "open") {
      detail.textContent = player.submitted ? "Abgegeben" : "Wartet auf Abgabe";
    } else if (player.guess === null) {
      detail.textContent = "Ausgesetzt";
    } else {
      detail.textContent = numbers.format(player.stake) + " Chips · Schätzung " + numbers.format(player.guess);
      if (round.status === "scored") {
        detail.textContent += " · ×" + player.multiplier + " = " + player.round_points + " Punkte";
      }
    }
    row.append(detail);
    return row;
  });
  ranking.replaceChildren(...rows);
  ranking.hidden = !rows.length;
  byId("empty-ranking").hidden = Boolean(rows.length);
}

function render(state) {
  const { host, me, players, round } = state;
  const previousRound = current?.code === state.code ? current.round?.number : null;
  if (previousRound !== round?.number) stakeForm.reset();
  current = state;

  entry.hidden = true;
  room.hidden = false;
  byId("subtitle").textContent = host ? "Spielleitung" : "Schätzspiel";
  byId("active-code").textContent = state.code;
  copyButton.hidden = !host;

  const balance = byId("balance");
  balance.hidden = !me;
  balance.textContent = me ? me.name + " · " + me.chips + " Chips übrig · " + me.points + " Punkte" : "";

  const inPlay = round?.status === "open";
  const revealed = round?.status === "revealed";
  const submitted = players.filter((player) => player.submitted).length;
  const ownSubmission = players.find((player) => player.mine);
  startForm.hidden = !host || !players.length || inPlay || revealed;
  stakeForm.hidden = host || !inPlay || ownSubmission?.submitted;
  if (me) byId("stake").max = me.chips;
  passButton.hidden = !host || !inPlay;
  scoreButton.hidden = !host || !revealed;
  byId("round-title").textContent = round ? "Runde " + round.number : "Schätzspiel";

  const question = byId("round-question");
  question.hidden = !round;
  question.textContent = round?.question ?? "";

  let status;
  if (!round) {
    status = host && players.length ? "Die nächste Runde kann starten." : "Die Runde startet, sobald die Spielleitung bereit ist.";
  } else if (inPlay) {
    status = submitted + " von " + players.length + " abgegeben.";
    if (ownSubmission?.submitted) status += " Dein Einsatz ist gespeichert.";
  } else if (revealed) {
    status = "Die Einsätze sind offen. Die Auswertung folgt.";
  } else {
    status = "Richtige Antwort · " + numbers.format(round.answer);
  }
  const statusElement = byId("round-status");
  if (statusElement.textContent !== status) statusElement.textContent = status;

  renderRanking(players, round);
}

async function refresh(code, required = false) {
  const version = ++refreshVersion;
  const state = await call("state", { room_code: code });
  if (version !== refreshVersion) return;
  if (!state) {
    if (required) throw new Error("Der Spielraum konnte nicht geöffnet werden.");
    return;
  }
  const snapshot = JSON.stringify(state);
  if (snapshot !== previousSnapshot) {
    render(state);
    previousSnapshot = snapshot;
  }
}

async function enter(code) {
  await refresh(code, true);
  history.replaceState(null, "", roomLink(code));
}

async function update(action, roundNumber, extra = {}) {
  const code = current.code;
  await call(action, { room_code: code, round_number: roundNumber, ...extra });
  await refresh(code, true);
}

function startPolling() {
  window.setInterval(async () => {
    if (!current || busy || polling || document.hidden) return;
    polling = true;
    try {
      await refresh(current.code);
      if (errorMessage.dataset.connection === "lost") {
        showError("");
        delete errorMessage.dataset.connection;
      }
    } catch (error) {
      if (!busy && (errorMessage.hidden || errorMessage.dataset.connection === "lost")) {
        errorMessage.dataset.connection = "lost";
        showError("Verbindung unterbrochen. Der Spielstand wird automatisch neu geladen.");
      }
    } finally {
      polling = false;
    }
  }, 2000);
}

async function initialize() {
  if (!supabaseUrl || !supabasePublishableKey) {
    showError("Das Online-Spiel ist noch nicht mit Supabase verbunden.");
    return;
  }
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm");
    client = createClient(supabaseUrl, supabasePublishableKey);
    const { data } = await client.auth.getSession();
    if (data.session && codeInput.value) await refresh(codeInput.value);
  } catch (error) {
    showError(client ? error.message : "Das Online-Spiel konnte nicht geladen werden.");
  }
  if (!client) return;

  createButton.disabled = false;
  joinForm.querySelector("button").disabled = false;
  createButton.addEventListener("click", () => void act(async () => {
    await ensureSession();
    await enter(await call("create_room"));
  }));

  handleForm(joinForm, async () => {
    await ensureSession();
    const code = codeInput.value.trim().toUpperCase();
    await call("join", { room_code: code, player_name: byId("player-name").value });
    await enter(code);
  });

  handleForm(startForm, async () => {
    const code = current.code;
    await call("start_round", {
      room_code: code,
      next_round: (current.round?.number ?? 0) + 1,
      question_text: byId("question").value,
      correct_answer: byId("answer").valueAsNumber,
    });
    startForm.reset();
    await refresh(code, true);
  });

  handleForm(stakeForm, () => update("submit", current.round.number, {
    chips_staked: byId("stake").valueAsNumber,
    estimate: byId("estimate").valueAsNumber,
  }));

  passButton.addEventListener("click", () => {
    if (window.confirm("Fehlende Personen setzen diese Runde aus. Einsätze jetzt aufdecken?")) {
      void act(() => update("pass_missing", current.round.number));
    }
  });
  scoreButton.addEventListener("click", () => void act(() => update("score", current.round.number)));
  copyButton.addEventListener("click", async () => {
    const status = byId("invite-status");
    try {
      await navigator.clipboard.writeText(roomLink(current.code).href);
      status.textContent = "Einladungslink kopiert.";
    } catch {
      status.textContent = "Teile den Spielcode " + current.code + ".";
    }
  });

  startPolling();
}

void initialize();
