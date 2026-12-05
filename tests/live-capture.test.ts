import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { captureSchema, toDraft } from "@/lib/extract/live"
import { spokenNumbers } from "@/lib/extract/spoken"
import { extractRequest } from "@/lib/extract/request"
import { explainLive } from "@/lib/explain/live"
import { explainIssue } from "@/lib/explain"
import { type Issue } from "@/lib/schemas"
import { readFile } from "node:fs/promises"
const order = {
  isOrder: true,
  currency: "MYR" as const,
  buyer: {
    type: "unknown" as const,
    name: null,
    tin: null,
    brn: null,
    idNo: null,
    phone: null,
    email: null,
  },
  lines: [
    {
      description: "Puffs",
      qty: "3",
      unit: null,
      unitPrice: "2.50",
      discount: null,
    },
  ],
  totals: { subtotal: null, total: "8", tax: null },
  confidence: [],
}
const chat = "3 Puffs at RM2.50 each. Written total RM8."
const issue: Issue = {
  code: "MISSING_BUYER_TIN",
  field: "buyer.tin",
  severity: "error",
  rule: "demo",
  message: "Sensitive source input must not reach the provider.",
}
const js = (body: unknown, live = true) =>
  new Request("http://localhost/api/extract", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(live ? { "x-invoiskaki-live": "1" } : {}),
    },
    body: JSON.stringify(body),
  })
const file = (name: string, bytes: number[], mime: string) => {
  const data = new FormData()
  data.set(
    name,
    new Blob([new Uint8Array(bytes)], { type: mime }),
    "private-name",
  )
  return new Request("http://localhost/api/extract", {
    method: "POST",
    body: data,
    headers: { "x-invoiskaki-live": "1" },
  })
}
const answer = (value: unknown) =>
  Response.json({
    status: "completed",
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(value) }],
      },
    ],
  })
const network = vi.fn<typeof fetch>()
beforeEach(() => {
  network.mockReset()
  vi.stubGlobal("fetch", network)
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("OPENAI_API_KEY", "unit-placeholder")
  vi.stubEnv("DEMO_CACHE", "0")
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
describe("live capture with a simulated provider", () => {
  it("uses strict Responses output with storage disabled and preserves a mismatching written total", async () => {
    network.mockResolvedValueOnce(answer(order))
    const r = await extractRequest(js({ text: chat, source: "whatsapp" }))
    expect(r.draft).toMatchObject({
      source: "whatsapp",
      totals: { subtotal: 750, total: 800 },
      lines: [{ qty: 3, unitPrice: 250 }],
    })
    expect(r.derivedFields).toEqual(["totals.subtotal"])
    const body = JSON.parse(String(network.mock.calls[0][1]?.body))
    expect(body).toMatchObject({
      store: false,
      text: { format: { type: "json_schema", strict: true } },
    })
  })
  it("omits identifiers and numbers absent from the text, including partial identifiers", () => {
    const raw = {
      ...order,
      buyer: { ...order.buyer, tin: "C1234", brn: "111111111111" },
      totals: { ...order.totals, total: "2" },
    }
    const r = toDraft(raw, { kind: "text", text: chat + " Ref C12345" })
    expect(r.draft.buyer.tin).toBeUndefined()
    expect(r.draft.buyer.brn).toBeUndefined()
    expect(r.draft.totals.total).toBeUndefined()
  })
  it("keeps unknown amounts absent and rejects foreign currency and non-orders", () => {
    expect(() =>
      toDraft(order, { kind: "text", text: "USD 3 Puffs" }),
    ).toThrow()
    expect(() =>
      toDraft({ ...order, isOrder: false }, { kind: "text", text: "Hello" }),
    ).toThrow()
    expect(captureSchema.safeParse({ ...order, extra: "value" }).success).toBe(
      false,
    )
  })
  it("never contacts the provider for an exact hit, disabled live mode or absent opt-in", async () => {
    const sample = await readFile("fixtures/05-manglish-chat.txt", "utf8")
    expect(
      (await extractRequest(js({ source: "text", text: sample }))).draft.totals
        .total,
    ).toBe(60000)
    await expect(
      extractRequest(js({ source: "text", text: chat }, false)),
    ).rejects.toMatchObject({ code: "CACHE_MISS" })
    vi.stubEnv("DEMO_CACHE", "1")
    await expect(
      extractRequest(js({ source: "text", text: chat })),
    ).rejects.toMatchObject({ code: "CACHE_MISS" })
    expect(network).not.toHaveBeenCalled()
  })
  it("rejects malformed images before transmission and requires review of photo identifiers", async () => {
    await expect(
      extractRequest(file("image", [1, 2, 3], "image/png")),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA" })
    expect(network).not.toHaveBeenCalled()
    network.mockResolvedValueOnce(
      answer({
        ...order,
        buyer: { ...order.buyer, tin: "C1234567" },
        confidence: [{ field: "buyer.tin", score: 1 }],
      }),
    )
    const r = await extractRequest(
      file("image", [255, 216, 255, 224], "image/jpeg"),
    )
    expect(r.draft.source).toBe("photo")
    expect(r.draft.confidence["buyer.tin"]).toBe(0.6)
  })
  it("transcribes a voice note then grounds numeric fields in the transcript", async () => {
    network
      .mockResolvedValueOnce(
        Response.json({
          text: "three Puffs at two ringgit each. Total six ringgit.",
        }),
      )
      .mockResolvedValueOnce(
        answer({
          ...order,
          lines: [{ ...order.lines[0], unitPrice: "2" }],
          totals: { ...order.totals, total: "6.00" },
        }),
      )
    const r = await extractRequest(
      file("audio", [79, 103, 103, 83, 1], "audio/ogg"),
    )
    expect(r.draft).toMatchObject({
      source: "voice",
      totals: { subtotal: 600, total: 600 },
    })
    expect(r.draft.confidence["totals.total"]).toBeLessThan(0.7)
    expect(spokenNumbers("dua ringgit lima puluh sen")).toBe("2.50")
  })
  it("fails clearly on a rate limit, refuses incomplete responses and never substitutes a different order", async () => {
    network
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(
        Response.json({ status: "incomplete", output: [] }),
      )
    await expect(
      extractRequest(js({ text: chat, source: "text" })),
    ).rejects.toMatchObject({ code: "AI_LIMIT" })
    await expect(
      extractRequest(js({ text: chat, source: "text" })),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" })
  })
  it("offers a tax-specific tip and refuses a buyer-form tip for a missing tax amount", async () => {
    const tax = { ...issue, code: "MISSING_REQUIRED_FIELD" as const, field: "totals.tax" }
    network.mockResolvedValueOnce(answer({ tips: ["tax"] })).mockResolvedValueOnce(answer({ tips: ["buyer"] }))
    const en = await explainLive([tax], "en", true)
    expect(en.mode).toBe("live")
    expect(en.explanations[0].text).toContain("only a final total")
    expect(await explainLive([tax], "ms", true)).toEqual({ mode: "template", explanations: [explainIssue(tax, "ms")] })
  })
  it("uses only reviewed explanations, preserves order and keeps private issue data out of OpenAI requests", async () => {
    network
      .mockResolvedValueOnce(answer({ tips: ["buyer"] }))
      .mockResolvedValueOnce(answer({ tips: ["amount"] }))
    const valid = await explainLive([issue], "ms", true)
    expect(valid.mode).toBe("live")
    expect(
      valid.explanations[0].text.startsWith(explainIssue(issue, "ms").text),
    ).toBe(true)
    expect(String(network.mock.calls[0][1]?.body)).not.toContain(issue.message)
    expect(await explainLive([issue], "en", true)).toEqual({
      mode: "template",
      explanations: [explainIssue(issue, "en")],
    })
  })
})
