const scoring = { base: 1, factor: 2, prize: 20, tiered: false, music: "off", audio: "" }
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
// Regular scales first, then pairs for a tie. Teams A and B alternate.
const waveScales = [
  ["Hässliche Stadt", "Schöne Stadt"], ["Geht gar nicht auf Pizza", "Passt super auf Pizza"],
  ["Riecht sehr scheiße", "Riecht sehr gut"], ["Schmeckt mir gar nicht", "Schmeckt mir richtig gut"],
  ["Vanilla", "Versaut"], ["Turnt ab", "Turnt an"],
  ["Hat kein Rizz", "Hat Rizz"], ["Verträgt wenig Alkohol", "Verträgt viel Alkohol"],
  ["Würde ich im Kampf besiegen", "Würde mich im Kampf besiegen"], ["Tut kaum weh", "Schlimmster Schmerz der Welt"],
  ["Schlimmste erste Nachricht beim Dating", "Super erste Nachricht beim Dating"], ["Langsam", "Schnell"],
  ["Schlimmstes Gefühl", "Schönstes Gefühl"], ["Würde ich mir nie kaufen", "Würde ich mir kaufen"],
].map(([left, right]) => ({ left, right }))
// Host notes of the former manual version, needed to recognise unchanged saved plans.
const oldWaveNotes = Array.from({ length: 7 }, (_, i) => {
  const [a, b] = waveScales.slice(2 * i, 2 * i + 2).map((s) => s.left + " ↔ " + s.right)
  return `${i < 5 ? "Runde " + (i + 1) : "Stechen " + (i - 4)}: A ${a}; B ${b}`
}).join("\n")
// Types without a list of questions.
export const questionless = ["manual", "objects", "laughter", "wavelength"]
export const videoTypes = ["manual", "laughter"]
// Older plans store a single video per game.
export const gameVideos = (g) => g?.videos ?? (g?.video ? [g.video] : [])
// The supplied event plan. Songs are played separately by the hosts.
const eventGame = (title, type, mode, size, prize, rules, extra = {}) => ({
  ...scoring, title, type, mode, size, prize, rules, fixed: true, ...extra,
})
// An optional third entry names a pair of pictures. The solution shows the price and stays hidden until the review.
const questions = (items) => items.map(([question, answer, picture]) => ({
  question, answer,
  ...(picture ? { image: `assets/schaetzen-${picture}-frage.webp`, answerImage: `assets/schaetzen-${picture}-loesung.webp` } : {}),
}))
export const defaultPlan = {
  title: "GeeLympiade",
  chips: 100,
  playerCount: 7,
  minBid: 1,
  freeChip: false,
  image: "",
  prizes: defaultPrizes,
  games: [
    eventGame("Schätzen", "estimate", "all", 1, 10,
      "Alle sieben spielen ohne Bieten. Pro Frage zählt der Abstand zur Lösung: 7 bis 1 Punkte, bei gleichem Abstand gleich viele. Nach zehn Fragen gewinnt die höchste Summe. Siegpunkte: Platz 1 = 10, Platz 2 = 6, Platz 3 = 3. Zeitangaben in Minuten eingeben, z. B. 1,4. Gleichstand auf Platz 1–3: Stechfrage nur für die Punktgleichen.",
      { estimatePoints: true, podium: [10, 6, 3], tieQuestions: questions([["Wie hoch ist der Berliner Fernsehturm (in Metern)?", 368], ["Wie lang war die Grenze rund um West-Berlin (in km)?", 155]]), questions: questions([
        ["Was kostet die Kunst-Kuh? (Euro)", 8000, "kuh"],
        ["Wie viel Prozent der Fernzüge der Deutschen Bahn waren 2025 pünktlich?", 60.1],
        ["Was kostet das signierte Foto von Kaiser Wilhelm II.? (Euro)", 1650, "wilhelm"],
        ["Wie viel Prozent der Berufstätigen in Deutschland hatten schon Sex am Arbeitsplatz?", 8],
        ["Was kostet das McRib-Duschgel? (Euro)", 17, "mcrib"],
        ["Wie viel Prozent der Deutschen glauben an intelligente Außerirdische?", 56],
        ["Was kostet die leere 6-Liter-Flasche Opus One? (Euro)", 1499, "opus"],
        ["Wie lange dauert ein durchschnittlicher Pornhub-Besuch 2026? (Minuten, z. B. 1,4)", 624],
        ["Was kostet das selbst gebaute Dieselfahrzeug? (Euro)", 900, "diesel"],
        ["In Irland kamen Zwillinge an verschiedenen Tagen zur Welt. Wie viele Tage lagen zwischen den Geburten?", 87],
      ]).map((q, i) => i === 7 ? { ...q, format: "duration" } : q) }),
    eventGame("Die einsame Ratte", "manual", "all", 1, 12,
      "Alle sieben spielen ohne Bieten. Eine Minute Absprache, dann verdeckt Rot (Ratte) oder Schwarz (loyal) legen und gemeinsam aufdecken. Genau einmal Rot: sofortiger Sieg. Mehrmals Rot: alle Roten scheiden aus. Alle Rot: niemand gewinnt. Alle Schwarz: nächste Runde. Bei zwei Übrigen: beide Schwarz = je 6 Punkte; einmal Rot = 12 Punkte für Rot; beide Rot = 0 Punkte.",
      { splitPrize: true, maxWinners: 2, allowNone: true }),
    eventGame("Wer würde eher?", "jury", "entrants", 4, 12,
      "Die vier Höchstbietenden spielen einzeln. Jury: nur die drei übrigen Spieler; die Spielleitung stimmt nicht mit. Jury und Spieler wählen geheim einen der neun hinterlegten Namen. Jeder Spieler erhält pro passender Jury-Stimme einen Punkt (0–3). Nach acht Fragen gewinnt die höchste Summe. Gleichstand: Backup-Fragen analog, danach Schnick-Schnack-Schnuck.",
      { juryHosts: false, candidates: ["Gert", "David", "Robert", "Rouven", "Leon", "Jonas", "Luis", "Mari", "Luca"],
        questions: [
          "Wer würde eher für 1.000 € eine Woche nicht duschen?",
          "Wer würde eher einer Sekte beitreten?",
          "Wer würde eher einem OnlyFans-Account subscriben?",
          "Wer würde eher bei einer Fernsehshow mitmachen?",
          "Wer würde eher eine Woche ohne Hilfsmittel in der Wildnis überleben?",
          "Wer würde eher auf einer öffentlichen Toilette masturbieren?",
          "Wer würde eher nicht merken, wenn plötzlich 500 € von der Kreditkarte abgebucht werden?",
          "Wer würde eher im Ausland versuchen, einen Polizisten zu bestechen?",
        ].map((question) => ({ question })),
        backup: ["Wer würde eher ein Partner-Tattoo machen?", "Wer würde eher im Urlaub die Zahnbürste vergessen?"] }),
    eventGame("Chop-Duell", "manual", "teams", 1, 10,
      "Die zwei Höchstbietenden spielen gegeneinander. Je eine volle 0,33-l-Bierflasche auf dem Tisch, Arme hinter dem Rücken. Auf Los greifen und leeren. Schaum zählt nicht. Die Spielleitung entscheidet. Zu knapp: Rückspiel."),
    eventGame("Eierlauf", "manual", "entrants", 4, 12,
      "Die vier Höchstbietenden laufen einzeln den gezeigten Parcours mit einem Tischtennisball auf dem Löffel. Ball heruntergefallen: aufheben, dort weiterlaufen und drei Strafsekunden addieren. Schnellste Gesamtzeit gewinnt. Gleiche Zeit: Stechen."),
    eventGame("Wavelength", "wavelength", "teams", 2, 10,
      "Fünf Runden, zehn Durchgänge, fünf pro Team. Eine Person sieht das Ziel auf dem Handy und nennt laut einen Begriff, der dort auf die Skala passt. Das restliche Team stellt den Zeiger. Hinweisgeber und Rater wechseln. Zielmitte = 4, daneben = 3, Rand = 2, sonst 0. Gleichstand: Ersatzskalen.",
      { regularCount: 10, scales: waveScales }),
    eventGame("Blamieren oder Kassieren", "buzzer", "teams", 1, 12,
      "Die zwei Höchstbietenden spielen. Die Spielleitung liest vor; Buzzern ist jederzeit erlaubt. Antwort binnen laut gezählter fünf Sekunden. Richtig = 1 Punkt, falsch = Gegner darf einmal klauen. Beide falsch = kein Punkt. Niemand buzzert: überspringen. Weiter startet die nächste Frage. Wer zuerst sieben Punkte hat, gewinnt. Gleichstand nach allen Fragen: Stechen.",
      { target: 7, steal: true, hostOnlyQuestion: true, manualTie: true, questions: questions([
        ["Ein Hoch auf die G’s: Welcher G fehlte letztes Jahr?", "Jonas"],
        ["Größtes Windrad der Welt: Wie viele Buchstaben hat „Windrad“?", "7"],
        ["Silvester-Video mit „One Dance“: Welchen Alkohol besingt Drake?", "Hennessy"],
        ["W wie Win: Für welches chemische Element steht W?", "Wolfram"],
        ["Mathe-Revolution 2026: Was ergibt 3 plus 3 mal 3?", "12"],
        ["Knochen im Körper: Das wievielte Jubiläum der G-Awards war 2024?", "Das 9."],
        ["Auslandsaufenthalt 2017: Wie heißt die Hauptstadt von Australien?", "Canberra"],
        ["Pizza und Italien: Wie heißt die Marke mit den drei Streifen?", "Adidas"],
        ["Flugreisen: Welcher Hersteller baut neben Boeing die meisten Passagierflugzeuge?", "Airbus"],
        ["Erkältungszeit: Wessen Vater betreibt eine Apotheke?", "Roberts Vater"],
        ["Oranienburger Straße: Wie heißt das legendäre Restaurant dort?", "Amrit"],
        ["Etablissement an der A100 (direkt nach Amrit): Wie heißt es?", "Artemis"],
        ["Reserve: Höchstes Gebäude der USA: In welcher Stadt steht es?", "New York"],
        ["Reserve: G-Awards: Welche ist Kategorie Nummer 1?", "Raucher des Jahres"],
        ["Reserve: Gründung der G’s 2015: Welche beiden Personen waren dabei?", "Mari und Luca (beide Namen nötig)"],
      ]) }),
    eventGame("Erkenne den Song", "buzzer", "teams", 2, 12,
      "Die Spielleitung spielt die Songs separat ab und stoppt beim ersten Buzzer. Das Team nennt binnen laut gezählter fünf Sekunden den korrekten Titel; bei Doppeltiteln gelten beide Namen. Interpret gibt keinen Zusatzpunkt. Richtig = 1 Punkt, falsch = anderes Team darf einmal klauen. Beide falsch = kein Punkt. Bis zu 15 Songs, zuerst acht Punkte gewinnt. Gleichstand: Backup-Songs.",
      { target: 8, regularCount: 15, steal: true, hostOnlyQuestion: true, manualTie: true, questions: questions([
        ["Song 1 · Coldplay", "Viva la Vida"], ["Song 2 · Peter Fox", "Haus am See"],
        ["Song 3 · The Killers", "Mr. Brightside"], ["Song 4 · Lady Gaga", "Just Dance"],
        ["Song 5 · Falco", "Rock Me Amadeus"], ["Song 6 · Eiffel 65", "Blue (Da Ba Dee)"],
        ["Song 7 · Vance Joy", "Riptide"], ["Song 8 · Avicii", "Levels"],
        ["Song 9 · Journey", "Don’t Stop Believin’"], ["Song 10 · Foster the People", "Pumped Up Kicks"],
        ["Song 11 · Toto", "Africa"], ["Song 12 · Peter Schilling", "Major Tom"],
        ["Song 13 · Nirvana", "Smells Like Teen Spirit"], ["Song 14 · Jan Delay", "Oh Jonny"],
        ["Song 15 · Gotye", "Somebody That I Used to Know"],
        ["Backup 1 · Cro", "Easy"], ["Backup 2 · Mark Forster", "Au Revoir"],
        ["Backup 3 · Mario", "Let Me Love You"],
      ]) }),
    eventGame("Erkenne das Objekt", "objects", "teams", 1, 14,
      "Spieler A ertastet mit Augenbinde fünf Gegenstände aus einer undurchsichtigen Tüte, je 20 Sekunden laut gezählt. B trägt währenddessen Augenbinde und Kopfhörer. Dann tauschen: dieselben fünf Gegenstände für B. Jeder Treffer = 1 Punkt. Mehr Treffer gewinnt. Gleichstand: gleichzeitig ein doppelter Extra-Gegenstand, wer ihn zuerst nennt, gewinnt. Material: fünf Gegenstände, ein doppelter, zwei Augenbinden, Kopfhörer und Tüte."),
    eventGame("Nicht lachen", "laughter", "teams", 3, 20,
      "Punkte zählen doppelt (bereits 20 pro Gewinner). Beide Teams sehen dieselben Videos und Fotos. Jeder Lacher = ein Minuspunkt fürs Team. Hörbares Lachen oder geöffneter Mund zählen; die Spielleitung darf die Definition vorher anpassen. Weniger Minuspunkte gewinnt. Gleichstand: Team A bringt B ohne Anfassen zum Lachen, danach umgekehrt. Je maximal 30 Sekunden, Zeit extern stoppen. Wer länger ernst bleibt, gewinnt. Beide halten durch: Schnick-Schnack-Schnuck der Captains."),
    eventGame("Beer Pong (Finale)", "manual", "teams", 3, 24,
      "Letztes Spiel, doppelte Punkte (bereits 24 pro Gewinner). Die sechs Höchstbietenden spielen. Die Spielleitung stellt Teams manuell anhand des aktuellen Punktestands zusammen: Team A = Platz 1, 4, 6; Team B = Platz 2, 3, 5 der sechs Mitspielenden. Klassische Beer-Pong-Regeln, standardmäßig ohne Airball-Shot; die Spielleitung kann dies ändern. Wer zuerst alle gegnerischen Becher getroffen hat, gewinnt.",
      { finalTeams: true }),
  ],
}

for (const type of ["jury", "objects", "laughter", "wavelength"]) {
  templates[type] = defaultPlan.games.find((g) => g.type === type)
}

// Plans saved by the original single-question editor can still be reused.
export function upgradePlan(plan) {
  // Only the room creator hosts, and bids are limited by the balance alone.
  const { soundtracks, hostNames, maxBid, ...settings } = plan
  return {
    ...settings,
    title: ["Game Night", "GeeAwards"].includes(plan.title) ? "GeeLympiade" : plan.title,
    prizes: plan.prizes ?? defaultPrizes,
    games: plan.games.map(({ question, answer, options, ...g }) => ({
      ...scoring,
      ...g,
      music: "off",
      audio: "",
      ...(question ? { questions: [{ question, answer, options }] } : {}),
    })),
  }
}
// Tips for durations are typed in minutes and compared in seconds.
export function parseMinutes(text) {
  const value = text.trim().replace(",", ".")
  const clock = /^(\d+):([0-5]\d)$/.exec(value)
  if (clock) return Number(clock[1]) * 60 + Number(clock[2])
  return /^(\d+\.?\d*|\.\d+)$/.test(value) ? Math.round(Number(value) * 60000) / 1000 : null
}
// Unchanged standard questions from older saved plans receive the supplied pictures.
function addPictures(q) {
  if (q.image || q.answerImage) return q
  const current = defaultPlan.games[0].questions.find((d) => d.image && d.question === q.question && d.answer === q.answer)
  return current ? { ...q, image: current.image, answerImage: current.answerImage } : q
}
// Only for new rooms: the server rejects any change to games already played in a running show.
export function renewPlan(saved) {
  const plan = upgradePlan(saved)
  const current = defaultPlan.games.find((g) => g.type === "wavelength")
  return {
    ...plan,
    games: plan.games.map((g) => {
      if (g.questions)
        return { ...g, ...(g.juryHosts ? { juryHosts: false } : {}), rules: g.rules?.replace("Zeitangaben in Minuten:Sekunden eingeben.", "Zeitangaben in Minuten eingeben, z. B. 1,4."), questions: g.questions.map((q) => q.format === "duration" && q.question
          ? { ...q, question: q.question.replace(/\(Minuten:Sekunden, z\. B\. (10:24|3:45)\)/, "(Minuten, z. B. 1,4)") } : addPictures(q)) }
      if (g.type === "manual" && g.mode === "teams" && g.rules?.includes("über Skalenduell"))
        return {
          ...g, type: current.type, rules: current.rules, scales: current.scales, regularCount: current.regularCount,
          hostNotes: g.hostNotes === oldWaveNotes ? "" : g.hostNotes,
          video: "",
        }
      return g
    }),
  }
}
export function formatMode(g) {
  if (g.mode === "all") return "Alle gegen alle"
  if (g.mode === "entrants") return g.size + " Spieler einzeln"
  if (g.mode === "solo") return "Einer gegen alle"
  return g.size + " gegen " + g.size
}
export function rank(players, player, previous = false) {
  const score = (p) => p.points - (previous ? p.gained : 0)
  return 1 + players.filter((p) => score(p) > score(player)).length
}
