import { beforeEach, afterEach, it, expect, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fixtures } from "@/lib/fixtures"
import { withStore } from "@/lib/store"
import { DraftRecord } from "@/lib/schemas"
import { POST as submit } from "@/app/api/drafts/[id]/submit/route"
import { POST as retry } from "@/app/api/drafts/[id]/retry/route"
import { POST as supplier } from "@/app/api/drafts/[id]/retry/supplier/route"
import { GET as pdf } from "@/app/api/drafts/[id]/pdf/route"
import { GET as archived } from "@/app/api/drafts/[id]/attempts/[revision]/route"
let dir: string
const time = new Date("2026-12-05T03:00:00Z")
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ik-retry-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", dir)
  vi.stubEnv("SUBMISSION_MODE", "mock")
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(time)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const req = (data: unknown) =>
  new Request("http://localhost", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  })
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const get = (id: string) => withStore((s) => s.get(id))
const finish = (id: string) => {
  vi.setSystemTime(Date.now() + 4000)
  return get(id)
}
async function sample() {
  const { draft, derivedFields } = (await fixtures())[0]
  return withStore((s) => s.create({ draft, derivedFields }))
}
const bytes = async (id: string, revision?: number) =>
  Buffer.from(
    await (
      await pdf(
        new Request(
          "http://localhost/pdf" + (revision ? "?attempt=" + revision : ""),
        ),
        ctx(id),
      )
    ).arrayBuffer(),
  )
it.each([
  ["tin", "bad-id", "C20000009999", "PARTY_IDENTITY", 202],
  ["msic", "bad-code", "56210", "UBL_STRUCTURE", 422],
] as const)(
  "preserves a %s rejection including its PDF and retries with a new simulator reference",
  async (field, bad, good, reason, http) => {
    const initial = await sample(),
      c = ctx(initial.id)
    withStore((s) => s.patchSeller({ [field]: bad }))
    expect((await submit(req({ revision: 1 }), c)).status).toBe(http)
    const original = finish(initial.id)
    expect(original.status).toBe("invalid")
    const originalPDF = await bytes(initial.id)
    expect(original.snapshot?.mockReason).toBe(reason)
    const opened = await retry(req({ revision: original.revision }), c)
    expect(opened.ok).toBe(true)
    const correction = DraftRecord.parse(await opened.json())
    expect(correction).toMatchObject({
      status: "draft",
      retryOf: original.revision,
      invoiceNo: original.invoiceNo,
      draft: original.snapshot!.draft,
    })
    expect(correction.snapshot).toBeUndefined()
    expect((await retry(req({ revision: original.revision }), c)).status).toBe(
      409,
    )
    expect(
      (await (await submit(req({ revision: correction.revision }), c)).json())
        .error.code,
    ).toBe("UNCHANGED_RETRY")
    expect(
      (
        await supplier(
          req({ revision: correction.revision, field, value: "bad" }),
          c,
        )
      ).status,
    ).toBe(422)
    const changed = DraftRecord.parse(
      await (
        await supplier(
          req({ revision: correction.revision, field, value: good }),
          c,
        )
      ).json(),
    )
    expect(
      (await submit(req({ revision: correction.revision }), c)).status,
    ).toBe(409)
    expect((await submit(req({ revision: changed.revision }), c)).status).toBe(
      202,
    )
    const final = finish(initial.id)
    expect(final.status).toBe("valid")
    expect(final.snapshot!.seller[field]).toBe(good)
    expect(withStore((s) => s.seller())[field]).toBe(bad)
    expect(final.snapshot!.submissionUID).not.toBe(
      original.snapshot!.submissionUID,
    )
    expect(final.snapshot!.uuid).not.toBe(original.snapshot!.uuid)
    expect(withStore((s) => s.archived(initial.id, original.revision))).toEqual(
      original,
    )
    expect(await bytes(initial.id, original.revision)).toEqual(originalPDF)
    expect(withStore((s) => s.attempts(initial.id))).toHaveLength(1)
    if (original.snapshot!.uuid)
      expect(
        withStore((s) => s.details(original.snapshot!.uuid!)),
      ).toMatchObject({ status: "Invalid", reason })
    expect((await retry(req({ revision: final.revision }), c)).status).toBe(409)
  },
)
it("does not treat a shared profile change as a seller correction on this invoice", async () => {
  const r = await sample(), c = ctx(r.id)
  withStore((s) => s.patchSeller({ msic: "bad-code" }))
  expect((await submit(req({ revision: r.revision }), c)).status).toBe(422)
  const rejected = get(r.id)
  await retry(req({ revision: rejected.revision }), c)
  const correction = get(r.id)
  withStore((s) => s.patchSeller({ msic: "56210" }))
  const unchanged = await submit(req({ revision: correction.revision }), c)
  expect(unchanged.status).toBe(409)
  expect((await unchanged.json()).error.code).toBe("UNCHANGED_RETRY")
  expect(get(r.id).revision).toBe(correction.revision)
  const edit = await supplier(req({
    revision: correction.revision, field: "msic", value: "56210",
  }), c)
  expect(edit.ok).toBe(true)
  expect((await submit(req({ revision: get(r.id).revision }), c)).status).toBe(202)
  expect(finish(r.id).status).toBe("valid")
  expect(withStore((s) => s.archived(r.id, rejected.revision))).toEqual(rejected)
})
it("blocks non-rejected and stale reopen attempts, ignores unrelated archived revisions, retains successive failures", async () => {
  const r = await sample(),
    c = ctx(r.id)
  expect((await retry(req({ revision: 1 }), c)).status).toBe(409)
  withStore((s) => s.patchSeller({ tin: "invalid-demo" }))
  await submit(req({ revision: 1 }), c)
  expect((await retry(req({ revision: 2 }), c)).status).toBe(409)
  const first = finish(r.id)
  expect((await retry(req({ revision: first.revision - 1 }), c)).status).toBe(
    409,
  )
  const replies = await Promise.all([
    retry(req({ revision: first.revision }), c),
    retry(req({ revision: first.revision }), c),
  ])
  expect(replies.map((x) => x.status).sort()).toEqual([200, 409])
  const corrected = get(r.id)
  const edited = withStore((s) =>
    s.review(r.id, {
      action: "edit",
      revision: corrected.revision,
      field: "buyer.name",
      value: "Revised demo name",
    }),
  )
  await submit(req({ revision: edited.revision }), c)
  const second = finish(r.id)
  expect(second.status).toBe("invalid")
  await retry(req({ revision: second.revision }), c)
  expect(withStore((s) => s.attempts(r.id)).map((a) => a.revision)).toEqual([
    second.revision,
    first.revision,
  ])
  const another = await sample()
  expect(
    (
      await archived(new Request("http://localhost"), {
        params: Promise.resolve({
          id: another.id,
          revision: String(first.revision),
        }),
      })
    ).status,
  ).toBe(404)
  expect(
    (await pdf(new Request("http://localhost/pdf?attempt=9999"), c)).status,
  ).toBe(404)
})
