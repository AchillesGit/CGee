const scoring = { base: 1, factor: 2, prize: 20, tiered: false }
export const templates = {
  manual: {
    ...scoring,
    title: "Bierpong",
    type: "manual",
    mode: "teams",
    size: 2,
    rules:
      "Werft abwechselnd auf die Becher des anderen Teams. Jeder Treffer nimmt einen Becher aus dem Spiel. Wer zuerst alle Becher trifft, gewinnt.",
  },
  quiz: {
    ...scoring,
    title: "Blamieren oder Kassieren",
    type: "quiz",
    mode: "all",
    size: 1,
    rules: "Tippe möglichst schnell auf die richtige Antwort.",
    questions: [
      {
        question: "Welcher Planet hat die kürzeste Umlaufzeit um die Sonne?",
        options: ["Venus", "Merkur", "Mars", "Jupiter"],
        answer: 1,
      },
    ],
  },
  estimate: {
    ...scoring,
    title: "Auf den Punkt",
    type: "estimate",
    mode: "all",
    size: 1,
    rules: "Gib deine Schätzung als Zahl ein. Je näher du dran bist, desto besser.",
    questions: [
      {
        question: "Wie viele Kilometer misst der Erdumfang am Äquator, auf ganze Kilometer gerundet?",
        answer: 40075,
      },
    ],
  },
  buzzer: {
    ...scoring,
    title: "Am Drücker",
    type: "buzzer",
    mode: "all",
    size: 1,
    rules:
      "Buzzere, sobald du die Lösung weißt. Wer zuerst buzzert, antwortet laut. Die Spielleitung entscheidet.",
    questions: [{ question: "Wie heißt die Hauptstadt von Kanada?", answer: "Ottawa" }],
  },
}
export const defaultPrizes = [30, 15, 5].map((value) => ({
  title: "Sachpreis · ca. " + value + " €",
  image: "",
}))
export const defaultSoundtracks = { intro: "", game: "" }
export const defaultPlan = {
  soundtracks: defaultSoundtracks,
  title: "GeeLympiade",
  chips: 100,
  image: "",
  prizes: defaultPrizes,
  games: Object.values(templates),
}

// Plans saved by the original single-question editor can still be reused.
export function upgradePlan(plan) {
  return {
    ...plan,
    title: ["Game Night", "GeeAwards"].includes(plan.title) ? "GeeLympiade" : plan.title,
    soundtracks: Object.fromEntries(["intro", "game"].map((key) => [key, plan.soundtracks?.[key]?.kind === "audio" ? plan.soundtracks[key] : ""])),
    prizes: plan.prizes ?? defaultPrizes,
    games: plan.games.map(({ question, answer, options, ...g }) => ({
      ...scoring,
      ...g,
      ...(question ? { questions: [{ question, answer, options }] } : {}),
    })),
  }
}
export function formatMode(g) {
  if (g.mode === "all") return "Alle gegen alle"
  if (g.mode === "solo") return "Einer gegen alle"
  return g.size + " gegen " + g.size
}
export function rank(players, player, previous = false) {
  const score = (p) => p.points - (previous ? p.gained : 0)
  return 1 + players.filter((p) => score(p) > score(player)).length
}
