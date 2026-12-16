export const templates = {
  manual: {
    title: "Bierpong",
    type: "manual",
    mode: "teams",
    size: 2,
    base: 1,
    factor: 2,
    rules:
      "Werft abwechselnd auf die Becher des anderen Teams. Jeder Treffer nimmt einen Becher aus dem Spiel. Wer zuerst alle Becher trifft, gewinnt.",
  },
  quiz: {
    title: "Blamieren oder Kassieren",
    type: "quiz",
    mode: "all",
    size: 1,
    base: 1,
    factor: 2,
    rules:
      "Alle spielen gleichzeitig. Tippe auf deinem Handy die richtige Antwort an. Die schnellste richtige Antwort gewinnt.",
    question: "Welcher Planet hat die kürzeste Umlaufzeit um die Sonne?",
    options: ["Venus", "Merkur", "Mars", "Jupiter"],
    answer: 1,
  },
  estimate: {
    title: "Auf den Punkt",
    type: "estimate",
    mode: "all",
    size: 1,
    base: 1,
    factor: 2,
    rules:
      "Gib deine Schätzung als Zahl ein. Wer am nächsten dran ist, gewinnt. Bei Gleichstand gewinnen alle gleich nahen Tipps.",
    question: "Wie viele Kilometer misst der Erdumfang am Äquator, auf ganze Kilometer gerundet?",
    answer: 40075,
  },
}
export const defaultPlan = { title: "Game Night", chips: 100, image: "", games: Object.values(templates) }
export function formatMode(g) {
  if (g.mode === "all") return "Alle gegen alle"
  if (g.mode === "solo") return "Einer gegen alle"
  return g.size + " gegen " + g.size
}
export function rank(players, player, previous = false) {
  const score = (p) => p.points - (previous ? p.gained : 0)
  return 1 + players.filter((p) => score(p) > score(player)).length
}
