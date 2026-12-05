import { mkdtempSync, rmSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, it, expect, vi } from "vitest"
import { fixtures } from "@/lib/fixtures"
import { withStore } from "@/lib/store"
import { assess } from "@/lib/rules"
import {
  GET as publicGet,
  POST as publicPost,
} from "@/app/api/buyer-form/[token]/route"
import { POST as issue } from "@/app/api/drafts/[id]/buyer-request/route"
import { GET as history } from "@/app/api/requests/route"
const now = new Date("2026-12-05T03:00:00Z")
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ik-d1-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", dir)
  vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3100")
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const req = (data: unknown) =>
  new Request("http://localhost/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  })
async function draft(n: number) {
  const { draft, derivedFields } = (await fixtures())[n - 1]
  return withStore((s) => s.create({ draft, derivedFields }, now))
}
const make = (id: string, revision = 1) =>
  issue(req({ revision, lang: "en" }), { params: Promise.resolve({ id }) })
const ctx = (token: string) => ({ params: Promise.resolve({ token }) })
const tokenOf = (url: string) => new URL(url).pathname.slice(3)
const read = (token: string) =>
  publicGet(new Request("http://localhost"), ctx(token))
const send = (token: string, data: unknown) => publicPost(req(data), ctx(token))
const tin = "C20000001111",
  brn = "202301001111"
const reply = { consent: true, values: { "buyer.tin": tin } }
it("06 scopes public context to TIN, consumes once, preserves BRN and exposes no token in storage or history", async () => {
  const r = await draft(6),
    issued = await make(r.id)
  expect(issued.status).toBe(201)
  const result = await issued.json(),
    token = tokenOf(result.formUrl)
  expect(token.length).toBe(32)
  expect(result.fields).toEqual(["buyer.tin"])
  expect(result.message === result.formUrl).toBe(true)
  const context = await read(token)
  expect(context.headers.get("cache-control")).toContain("no-store")
  expect(await context.json()).toEqual({
    sellerName: withStore((s) => s.seller()).name,
    invoiceNo: r.invoiceNo,
    total: 1240000,
    fields: ["buyer.tin"],
  })
  expect(
    readFileSync(join(dir, "invoiskaki.sqlite")).includes(Buffer.from(token)),
  ).toBe(false)
  const simultaneous = await Promise.all([
    send(token, reply),
    send(token, reply),
  ])
  expect(simultaneous.map((res) => res.status).sort()).toEqual([200, 410])
  expect(await simultaneous.find((res) => res.ok)!.json()).toEqual({
    received: true,
  })
  expect(await (await read(token)).json()).toEqual(
    await (await read("absent")).json(),
  )
  const updated = withStore((s) => s.get(r.id))
  expect(updated.revision).toBe(2)
  expect(updated.draft.buyer).toEqual({ ...r.draft.buyer, tin })
  expect(
    withStore((s) => assess(updated.draft, s.seller(), now, updated.confirmed))
      .ready,
  ).toBe(true)
  const list = await (await history()).json()
  expect(list[0].state).toBe("completed")
  expect(JSON.stringify(list)).not.toContain(token)
  expect(Object.keys(list[0]).sort()).toEqual([
    "createdAt",
    "draftId",
    "expiresAt",
    "fields",
    "invoiceNo",
    "requestId",
    "state",
  ])
})
it("06 rejects absent consent, an extra field, an incomplete value and an ineligible general TIN without consuming the link", async () => {
  const r = await draft(6),
    token = tokenOf((await (await make(r.id)).json()).formUrl)
  for (const data of [
    { values: reply.values },
    { ...reply, consent: false },
    { ...reply, values: { ...reply.values, "buyer.brn": brn } },
    { ...reply, values: {} },
    { ...reply, values: { "buyer.tin": "EI00000000010" } },
    { ...reply, values: { "buyer.tin": "invalid" } },
  ]) {
    expect((await send(token, data)).ok).toBe(false)
    expect(withStore((s) => s.get(r.id))).toEqual(r)
  }
  expect((await send(token, reply)).ok).toBe(true)
})
it("02 requires both IDs and keeps the remaining address warning", async () => {
  const r = await draft(2),
    result = await (await make(r.id)).json(),
    token = tokenOf(result.formUrl)
  expect(result.fields).toEqual(["buyer.tin", "buyer.brn"])
  expect((await send(token, reply)).status).toBe(422)
  expect(
    (
      await send(token, {
        consent: true,
        values: { "buyer.tin": tin, "buyer.brn": brn },
      })
    ).ok,
  ).toBe(true)
  const saved = withStore((s) => s.get(r.id))
  const v = withStore((s) =>
    assess(saved.draft, s.seller(), now, saved.confirmed),
  )
  expect(v.requestFields).toEqual([])
  expect(v.issues).toContainEqual(
    expect.objectContaining({ field: "buyer.address", severity: "warning" }),
  )
})
it("replacement, seller edits, stale revisions and expiry at the 30-minute boundary protect the draft", async () => {
  const r = await draft(6),
    first = tokenOf((await (await make(r.id)).json()).formUrl),
    second = tokenOf((await (await make(r.id)).json()).formUrl)
  expect((await read(first)).status).toBe(410)
  expect((await send(first, reply)).status).toBe(410)
  const updated = withStore((s) =>
    s.update(r.id, { revision: 1, draft: r.draft, confirmed: {} }),
  )
  expect((await send(second, reply)).status).toBe(410)
  expect((await make(r.id, 1)).status).toBe(409)
  const third = tokenOf(
    (await (await make(r.id, updated.revision)).json()).formUrl,
  )
  vi.setSystemTime(+now + 30 * 60000 - 1)
  expect((await read(third)).ok).toBe(true)
  vi.setSystemTime(+now + 30 * 60000)
  expect((await read(third)).status).toBe(410)
  expect((await send(third, reply)).status).toBe(410)
  expect(withStore((s) => s.requestHistory()).map((x) => x.state)).toEqual([
    "expired",
    "revoked",
    "revoked",
  ])
})
it("never issues links for complete businesses, individuals or unknown buyers", async () => {
  for (const n of [1, 3, 4])
    expect((await make((await draft(n)).id)).status).toBe(409)
})
it("the seller can revoke a pending request by its non-secret history ID", async () => {
  const r = await draft(6),
    token = tokenOf((await (await make(r.id)).json()).formUrl)
  const [entry] = withStore((s) => s.requestHistory())
  expect(
    withStore((s) =>
      s.revokeRequest(r.id, { revision: 1, requestId: entry.requestId }),
    ),
  ).toEqual({ revoked: true })
  expect((await send(token, reply)).status).toBe(410)
  expect(withStore((s) => s.requestHistory())[0].state).toBe("revoked")
})
