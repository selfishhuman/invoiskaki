import { AppError } from "../errors"
import { ExtractInput } from "../schemas"
import { replay } from "./cache"
import {
  IMAGE_BYTES,
  IMAGE_TYPES,
  JSON_BYTES,
  MULTIPART_BYTES,
  TEXT_BYTES,
} from "./limits"

const large = () =>
  new AppError(
    413,
    "INPUT_TOO_LARGE",
    "Use up to 64 KiB of text or a 4 MiB image.",
  )
const invalid = () =>
  new AppError(
    400,
    "INVALID_INPUT",
    "Send a sample ID, nonempty order text, or a single image.",
  )
// Enforce actual streamed size before JSON or multipart decoding, even without Content-Length.
async function bounded(req: Request, limit: number) {
  if (Number(req.headers.get("content-length")) > limit) throw large()
  const reader = req.body?.getReader()
  if (!reader) throw invalid()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw large()
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks, size)
}

export async function extractRequest(req: Request) {
  const contentType = req.headers.get("content-type") ?? ""
  const type = contentType.split(";")[0].trim().toLowerCase()
  if (type === "application/json") {
    const bytes = await bounded(req, JSON_BYTES)
    let data: unknown
    try {
      data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
    } catch {
      throw invalid()
    }
    const parsed = ExtractInput.safeParse(data)
    if (!parsed.success) throw invalid()
    if ("fixtureId" in parsed.data)
      return replay({ kind: "fixture", id: parsed.data.fixtureId })
    if (Buffer.byteLength(parsed.data.text, "utf8") > TEXT_BYTES) throw large()
    if (!parsed.data.text.trim()) throw invalid()
    return replay({ kind: "text", text: parsed.data.text })
  }
  if (type !== "multipart/form-data")
    throw new AppError(
      415,
      "UNSUPPORTED_MEDIA",
      "Send JSON or a multipart PNG or JPEG image.",
    )
  const bytes = await bounded(req, MULTIPART_BYTES)
  let form: FormData
  try {
    form = await new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": contentType },
    }).formData()
  } catch {
    throw invalid()
  }
  const parts = [...form.entries()]
  if (parts.length !== 1 || parts[0][0] !== "image") throw invalid()
  const file = parts[0][1]
  if (typeof file === "string" || file.size === 0) throw invalid()
  if (file.size > IMAGE_BYTES) throw large()
  if (!IMAGE_TYPES.includes(file.type))
    throw new AppError(415, "UNSUPPORTED_MEDIA", "Choose a PNG or JPEG image.")
  return replay({
    kind: "image",
    bytes: new Uint8Array(await file.arrayBuffer()),
  })
}
