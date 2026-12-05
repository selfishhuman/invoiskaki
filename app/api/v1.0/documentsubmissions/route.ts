import { AppError } from "@/lib/errors"
import { handle, json } from "@/lib/http"
import { Envelope, MAX_BODY } from "@/lib/mock/verify"
import { mockOnly } from "@/lib/mock/store"
import { withStore } from "@/lib/store"
export function POST(req: Request) {
  return handle(async () => {
    mockOnly()
    if (
      req.headers.get("content-type")?.split(";")[0].trim() !==
      "application/json"
    )
      throw new AppError(415, "JSON_REQUIRED", "Send JSON.")
    const reader = req.body?.getReader(),
      chunks: Uint8Array[] = []
    let size = 0
    if (!reader)
      throw new AppError(
        400,
        "INVALID_ENVELOPE",
        "Expected a document envelope.",
      )
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        if (size > MAX_BODY) {
          await reader.cancel()
          throw new AppError(
            413,
            "SUBMISSION_TOO_LARGE",
            "Submission exceeds 5 MB.",
          )
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    let data: unknown
    try {
      data = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
      )
    } catch {
      throw new AppError(400, "INVALID_ENVELOPE", "Expected JSON.")
    }
    const parsed = Envelope.safeParse(data)
    if (!parsed.success)
      throw new AppError(
        400,
        "INVALID_ENVELOPE",
        "Expected 1–100 document entries.",
      )
    const receipt = withStore((s) => s.receive(parsed.data))
    return json(receipt, receipt.acceptedDocuments.length ? 202 : 400)
  })
}
