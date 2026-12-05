// Optional, buyer-only entry point for the trusted demo network. No access log.
import { createServer } from "node:http"
const host = process.env.BUYER_HOST || "127.0.0.1"
const port = Number(process.env.BUYER_PORT || 3100)
const sellerPort = Number(process.env.SELLER_PORT || 3000)
for (const n of [port, sellerPort])
  if (!Number.isInteger(n) || n < 1 || n > 65535)
    throw Error("Invalid demo port")
const server = createServer(async (req, res) => {
  const end = (code, message) => {
    res.writeHead(code, {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    })
    res.end(message)
  }
  const path = req.url || ""
  if (!/^\/f\/[A-Za-z0-9_-]{32}(?:\?lang=(?:ms|en))?$/.test(path))
    return end(404, "Unavailable.")
  if (req.method !== "GET" && req.method !== "POST")
    return end(405, "Unavailable.")
  try {
    const data = []
    if (req.method === "POST") {
      if (
        req.headers["content-type"]?.split(";")[0] !==
        "application/x-www-form-urlencoded"
      )
        return end(415, "Use the buyer form.")
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 4096) return end(413, "Form too large.")
        data.push(chunk)
      }
    }
    const upstream = await fetch("http://127.0.0.1:" + sellerPort + path, {
      method: req.method,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        "accept-language": String(req.headers["accept-language"] || "en"),
        ...(req.method === "POST"
          ? { "content-type": "application/x-www-form-urlencoded" }
          : {}),
      },
      ...(req.method === "POST" ? { body: Buffer.concat(data) } : {}),
    })
    const headers = {}
    for (const key of [
      "content-type",
      "cache-control",
      "referrer-policy",
      "content-security-policy",
      "x-robots-tag",
      "x-content-type-options",
    ]) {
      const value = upstream.headers.get(key)
      if (value) headers[key] = value
    }
    res.writeHead(upstream.status, headers)
    res.end(await upstream.text())
  } catch {
    if (!res.headersSent) end(503, "Demo server unavailable.")
    else res.end()
  }
})
server.listen(port, host, () =>
  console.info("Buyer-only demo listener ready on port " + port),
)
