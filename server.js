import http from "node:http"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { extname } from "node:path"
import { networkInterfaces } from "node:os"
import { database } from "./database.js"

const { rpc, close } = await database(process.env.SHOW_DB || ".spielabend")
const streams = new Map()
const mime = {
  ".mp3": "audio/mpeg",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
}
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n.family === "IPv4")
const lan = addresses.find((n) => !n.internal)?.address || ""
const page = (await readFile("index.html", "utf8")).replace(
  '<html lang="de">',
  `<html lang="de" data-lan="${lan}">`,
)
const server = http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://localhost")
  res.setHeader("Cache-Control", "no-store")
  res.setHeader("X-Content-Type-Options", "nosniff")
  try {
    if (pathname === "/rpc" && req.method === "POST") {
      if (req.headers["content-type"] !== "application/json") {
        res.writeHead(415).end()
        return
      }
      let uid = req.headers.cookie?.match(/(?:^|; )show=([a-f0-9-]{36})(?:;|$)/)?.[1]
      if (!uid) {
        uid = randomUUID()
        res.setHeader("Set-Cookie", `show=${uid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`)
      }
      let body = ""
      req.setEncoding("utf8")
      for await (const part of req) {
        body += part
        if (body.length > 4500000) {
          res
            .writeHead(413, { "Content-Type": "application/json" })
            .end(
              JSON.stringify({ error: "Spielplan zu groß. Bitte verwende kleinere Bilder oder Bildlinks." }),
            )
          return
        }
      }
      const payload = JSON.parse(body)
      const result = await rpc(uid, payload)
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result))
      if (payload.action)
        for (const [client, code] of streams) if (code === result) client.write("data: changed\n\n")
      return
    }
    if (pathname === "/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", Connection: "keep-alive" })
      streams.set(res, searchParams.get("room"))
      res.on("close", () => streams.delete(res))
      res.write("data: connected\n\n")
      return
    }
    if (pathname === "/" || pathname === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page)
      return
    }
    if (
      !/^\/(app\.js|editor\.js|views\.js|games\.js|connection\.js|soundtracks\.js|soundtrack\.js|media-store\.js|online-config\.js|styles\.css|favicon\.svg|assets\/[\w.-]+)$/.test(
        pathname,
      )
    ) {
      res.writeHead(404).end()
      return
    }
    const file = await readFile("." + pathname)
    res.writeHead(200, { "Content-Type": mime[extname(pathname)] || "application/octet-stream" }).end(file)
  } catch (e) {
    res
      .writeHead(400, { "Content-Type": "application/json" })
      .end(JSON.stringify({ error: e.code === "P0001" ? e.message : "Anfrage fehlgeschlagen." }))
  }
})
const port = Number(process.env.PORT || 3000)
server.listen(port, "0.0.0.0", () => {
  for (const nic of addresses) {
    console.log(`GeeLympiade · http://${nic.address}:${port}/`)
  }
})
async function shutdown() {
  for (const connection of streams.keys()) connection.end()
  server.close(async () => {
    await close()
  })
}
process.once("SIGINT", shutdown)
process.once("SIGTERM", shutdown)
