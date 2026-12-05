// Read-only smoke check against a running local server. Nothing is submitted or saved.
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
const origin = new URL(process.argv[2] || "http://127.0.0.1:3000")
if (!["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname))
  throw Error("Use a local demo server")
const manifest = JSON.parse(
  await readFile(new URL("../fixtures/manifest.json", import.meta.url), "utf8"),
)
const post = (body, headers) =>
  fetch(new URL("/api/extract", origin), { method: "POST", body, headers })
const json = (data) =>
  post(JSON.stringify(data), { "Content-Type": "application/json" })
for (const f of manifest) {
  const raw = await readFile(
    new URL("../fixtures/" + f.input.file, import.meta.url),
  )
  const expected = JSON.parse(
    await readFile(
      new URL("../fixtures/" + f.expected, import.meta.url),
      "utf8",
    ),
  )
  let req
  if (f.input.kind === "image") {
    const form = new FormData()
    form.set(
      "image",
      new Blob([raw], { type: "image/png" }),
      "different-name.png",
    )
    req = post(form)
  } else
    req = json({
      source: "text",
      text: raw.toString("utf8").trim().replace(/\r?\n/g, "\r\n"),
    })
  const a = await req,
    b = await json({ fixtureId: f.id })
  assert.equal(a.status, 200)
  assert.equal(b.status, 200)
  const hit = await a.json()
  assert.deepEqual(hit, await b.json())
  assert.deepEqual(hit.draft, expected)
  assert.deepEqual(
    hit.derivedFields,
    f.id.startsWith("05-") ? ["totals.subtotal", "totals.total"] : [],
  )
  console.log(f.id, "· fixture and original input match")
}
const miss = await json({ source: "text", text: "Unknown demo order" })
assert.equal(miss.status, 503)
assert.equal((await miss.json()).error.code, "CACHE_MISS")
console.log("Unknown order declined; no drafts created by this script.")
