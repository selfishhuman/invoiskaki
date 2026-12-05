import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFile, mkdtemp, rm } from "node:fs/promises"
import path from "node:path"
import { tmpdir } from "node:os"
import { createHash } from "node:crypto"
import { POST } from "@/app/api/extract/route"
import { cacheKey, replay } from "@/lib/extract/cache"
import {
  IMAGE_BYTES,
  JSON_BYTES,
  MULTIPART_BYTES,
  TEXT_BYTES,
} from "@/lib/extract/limits"
import { fixtures } from "@/lib/fixtures"
import { ExtractResult } from "@/lib/schemas"
import { withStore } from "@/lib/store"
import { validate } from "@/lib/rules"

const url = "http://localhost/api/extract"
const json = (data: unknown) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  })
const postFile = (
  bytes: Uint8Array,
  type = "image/png",
  name = "receipt.png",
  field = "image",
) => {
  const form = new FormData()
  form.append(field, new Blob([new Uint8Array(bytes)], { type }), name)
  return new Request(url, { method: "POST", body: form })
}
const samples = await fixtures()
beforeEach(() => {
  vi.stubEnv("DEMO_CACHE", "1")
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw Error("Unexpected network call")
    }),
  )
})
afterEach(() => {
  try {
    expect(globalThis.fetch).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})
describe("C1 · offline extraction", () => {
  for (const f of samples)
    it("replays " + f.id + " by fixture ID and original input", async () => {
      const expected = { draft: f.draft, derivedFields: f.derivedFields }
      const bytes = await readFile(path.join("fixtures", f.input.file))
      const requests = [
        json({ fixtureId: f.id }),
        f.input.kind === "image"
          ? postFile(bytes)
          : json({ text: bytes.toString(), source: f.input.source }),
      ]
      for (const req of requests) {
        const res = await POST(req)
        expect(res.status).toBe(200)
        expect(res.headers.get("cache-control")).toBe("no-store")
        expect(ExtractResult.parse(await res.json())).toEqual(expected)
      }
    })
  it("uses specified namespaced 128-bit hash prefix, UTF-8, trimmed boundaries and LF", () => {
    const text = " \r\nsatu\r\ndua ☕  \r\n"
    expect(cacheKey({ kind: "text", text })).toBe(
      createHash("sha256")
        .update("text:satu\ndua ☕")
        .digest("hex")
        .slice(0, 32),
    )
    const bytes = Uint8Array.of(0, 255, 13, 10)
    expect(cacheKey({ kind: "image", bytes })).toBe(
      createHash("sha256")
        .update("image:")
        .update(bytes)
        .digest("hex")
        .slice(0, 32),
    )
    expect(cacheKey({ kind: "text", text: "a" })).not.toBe(
      cacheKey({ kind: "image", bytes: Buffer.from("a") }),
    )
  })
  it("accepts LF and CRLF while preserving internal content", async () => {
    const f = samples[0],
      raw = (await readFile(path.join("fixtures", f.input.file), "utf8"))
        .trim()
        .replaceAll("\r\n", "\n")
    for (const text of [raw, "  " + raw.replaceAll("\n", "\r\n") + "\n"]) {
      const res = await POST(json({ source: "text", text }))
      expect((await res.json()).draft).toEqual(f.draft)
    }
    expect((await POST(json({ source: "text", text: raw + "!" }))).status).toBe(
      503,
    )
  })
  it("never uses a filename, arbitrary fixture ID or near-match as a fallback", async () => {
    const f = samples.find((x) => x.input.kind === "image")!
    const bytes = await readFile(path.join("fixtures", f.input.file))
    bytes[bytes.length - 1] ^= 1
    for (const req of [
      postFile(bytes, "image/png", f.input.file),
      json({ fixtureId: "../" + f.id }),
      json({ source: "whatsapp", text: "private input: 123" }),
    ]) {
      const r = await POST(req)
      expect(r.status).toBe(503)
      expect(await r.json()).toEqual({
        error: { code: "CACHE_MISS", message: expect.any(String) },
      })
    }
  })
  it("never retains caller modifications or creates drafts during replay", async () => {
    const f = samples[0],
      a = await replay({ kind: "fixture", id: f.id })
    a.draft.buyer.name = "Changed"
    expect((await replay({ kind: "fixture", id: f.id })).draft.buyer.name).toBe(
      f.draft.buyer.name,
    )
  })
  it("preserves receipt uncertainty, stated totals and derived totals through creation", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ik-c1-"))
    try {
      const now = new Date("2026-12-05T12:00:00Z")
      const [r, m] = await Promise.all(
        [samples[3], samples[4]].map((f) =>
          replay({ kind: "fixture", id: f.id }),
        ),
      )
      withStore((store) => {
        expect(store.list()).toHaveLength(0)
        const photo = store.create(r, now)
        expect(photo.draft.issueDate).toBe(now.toISOString())
        expect(photo.draft.totals.total).toBe(26500)
        expect(
          validate(photo.draft, store.seller(), now)
            .filter((x) => x.code === "LOW_CONFIDENCE")
            .map((x) => x.field),
        ).toEqual(["buyer.type", "lines.1.qty"])
        expect(store.create(m, now)).toMatchObject({
          draft: { totals: { total: 60000 } },
          derivedFields: ["totals.subtotal", "totals.total"],
        })
      }, dir)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
  it("bounds raw requests, pasted UTF-8 text and files before lookup", async () => {
    for (const req of [
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json", "content-length": "3" },
        body: "X".repeat(JSON_BYTES + 1),
      }),
      json({ source: "text", text: "é".repeat(TEXT_BYTES / 2 + 1) }),
      postFile(new Uint8Array(IMAGE_BYTES + 1)),
      new Request(url, {
        method: "POST",
        headers: { "content-type": "multipart/form-data; boundary=x" },
        body: new Uint8Array(MULTIPART_BYTES + 1),
      }),
    ])
      expect((await POST(req)).status).toBe(413)
  })
  it("rejects malformed envelopes and unsupported input types", async () => {
    for (const req of [
      json({ text: "  ", source: "text" }),
      json({ fixtureId: samples[0].id, text: "a", source: "text" }),
      json({ text: "a", source: "photo" }),
      postFile(Uint8Array.of(10), "image/png", "x.png", "wrong"),
      postFile(new Uint8Array()),
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      }),
      new Request(url, {
        method: "POST",
        headers: { "content-type": "multipart/form-data" },
        body: "bad",
      }),
    ])
      expect((await POST(req)).status).toBe(400)
    expect((await POST(postFile(Uint8Array.of(1), "text/plain"))).status).toBe(
      415,
    )
    expect(
      (await POST(new Request(url, { method: "POST", body: "text" }))).status,
    ).toBe(415)
  })
  it("keeps unknown input offline when demo settings change", async () => {
    vi.stubEnv("DEMO_CACHE", "0")
    vi.stubEnv("RECORD_CACHE", "1")
    expect(
      (await POST(json({ source: "text", text: "Unrecognised order" }))).status,
    ).toBe(503)
  })
})
