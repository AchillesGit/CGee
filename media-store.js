// Audio/video bytes never leave this browser. Plans contain only these small descriptors.
export const mediaLimits = { audio: 30 * 1024 ** 2, video: 200 * 1024 ** 2, total: 1024 ** 3 }
const types = {
  audio: /^(audio\/(mpeg|mp3|mp4|x-m4a|aac|ogg|wav|x-wav|webm))$/,
  video: /^(video\/(mp4|webm))$/,
}
export function validateFile(file, kind) {
  if (file.name?.length > 200) throw new Error("Bitte den Dateinamen auf maximal 200 Zeichen kürzen.")
  if (!types[kind]?.test(file.type)) throw new Error(kind === "audio"
    ? "Bitte MP3, M4A, AAC, OGG oder WAV wählen."
    : "Bitte MP4 (H.264/AAC empfohlen) oder WebM wählen. MOV vorher als MP4 exportieren.")
  if (!file.size || file.size > mediaLimits[kind])
    throw new Error(`Datei zu groß oder leer. Maximal ${Math.round(mediaLimits[kind] / 1024 ** 2)} MB pro ${kind === "audio" ? "Audiodatei" : "Video"}.`)
}
function localId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // getRandomValues is also available on an HTTP LAN address.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = [...bytes].map((n) => n.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
let opening
function database() {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("geelympiade-media", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("files", { keyPath: "id" })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { opening = null; reject(new Error("Lokaler Medienspeicher nicht verfügbar. Bitte einen normalen Browser ohne Privatmodus verwenden.")) }
  })
}
async function transact(mode, operation) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", mode)
    const request = operation(tx.objectStore("files"))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = tx.onerror = () => reject(new Error("Nicht genug lokaler Speicher oder Speicherung blockiert. Bitte kleinere Dateien wählen."))
  })
}
export async function saveMedia(file, kind, original = null) {
  validateFile(file, kind)
  if (original && (original.name !== file.name || original.size !== file.size))
    throw new Error("Bitte dieselbe Originaldatei wählen (Name und Größe müssen übereinstimmen).")
  const id = original?.id ?? localId()
  const ref = { id, kind, name: file.name.slice(0, 200), size: file.size }
  const db = await database()
  // Check and write in the same transaction so simultaneous selections cannot exceed the budget.
  await new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite"), store = tx.objectStore("files")
    let over = false
    const all = store.getAll()
    all.onsuccess = () => {
      const total = all.result.reduce((sum, item) => sum + (item.id === id ? 0 : item.size), 0)
      if (total + file.size > mediaLimits.total) { over = true; tx.abort(); return }
      store.put({ ...ref, blob: file })
    }
    tx.oncomplete = resolve
    tx.onabort = tx.onerror = () => reject(new Error(over
      ? "Maximal 1 GB lokale Medien. Nicht mehr benötigte Dateien unter Show anpassen entfernen."
      : "Datei konnte lokal nicht gespeichert werden. Bitte freien Speicher prüfen oder eine kleinere Datei wählen."))
  })
  // Best effort: browsers may still evict data. Original files should remain on the laptop.
  navigator.storage?.persist?.().catch(() => {})
  return ref
}
export const getMedia = (id) => transact("readonly", (store) => store.get(id))
export const listMedia = () => transact("readonly", (store) => store.getAll()).then((rows) => rows.map(({ blob, ...ref }) => ref))
export const deleteMedia = (id) => transact("readwrite", (store) => store.delete(id))
