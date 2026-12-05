import { PDFDocument } from "pdf-lib"
import { ReceiptMime, type ReceiptFile } from "../receipt"
import { AppError } from "../errors"
import { ExtractInput } from "../schemas"
import { liveEnabled } from "./provider"
import { extractLive } from "./live"
import { extractAudio } from "./audio"
import { replay } from "./cache"
import {
  IMAGE_BYTES,
  JSON_BYTES,
  MULTIPART_BYTES,
  TEXT_BYTES,
} from "./limits"

const large = () =>
  new AppError(
    413,
    "INPUT_TOO_LARGE",
    "Use up to 64 KiB of text or a 4 MiB file.",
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

export async function extractReceipt(req:Request) {
  let source: ReceiptFile | undefined
  const result=await extractRequest(req, file=>{source=file})
  if (!source) throw invalid()
  return {result,source}
}
export async function extractRequest(req: Request, retain?: (file:ReceiptFile)=>void) {
  const allowLive =
    req.headers.get("x-invoiskaki-live") === "1" && liveEnabled()
  const contentType = req.headers.get("content-type") ?? ""
  const type = contentType.split(";")[0].trim().toLowerCase()
  if(retain && type!=="multipart/form-data") throw invalid()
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
    try {
      return await replay({ kind: "text", text: parsed.data.text })
    } catch (e) {
      if (!(e instanceof AppError && e.code === "CACHE_MISS" && allowLive))
        throw e
    }
    return extractLive({ kind: parsed.data.source, text: parsed.data.text })
  }
  if (type !== "multipart/form-data")
    throw new AppError(
      415,
      "UNSUPPORTED_MEDIA",
      "Send JSON or a supported receipt or audio upload.",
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
  if (parts.length !== 1 || !["image", "audio"].includes(parts[0][0]))
    throw invalid()
  const file = parts[0][1]
  if (typeof file === "string" || file.size === 0) throw invalid()
  if (file.size > IMAGE_BYTES) throw large()
  if (parts[0][0] === "audio") {
    if(retain) throw invalid()
    if (!allowLive)
      throw new AppError(503, "AI_UNAVAILABLE", "Voice needs live mode.")
    return extractAudio(file)
  }
  const mime=ReceiptMime.safeParse(file.type)
  if (!mime.success) throw new AppError(415,"UNSUPPORTED_MEDIA","Choose a PNG, JPEG or PDF receipt.")
  const image=new Uint8Array(await file.arrayBuffer())
  const pdf=mime.data==="application/pdf"
  const png = Buffer.from(image.subarray(0, 8)).equals(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  )
  const jpeg = image[0] === 255 && image[1] === 216 && image[2] === 255
  if (pdf) {
    try {
      if (!Buffer.from(image.subarray(0,5)).equals(Buffer.from("%PDF-"))) throw invalid()
      const doc=await PDFDocument.load(image,{updateMetadata:false})
      if(doc.getPageCount()<1 || doc.getPageCount()>10) throw invalid()
    } catch {throw new AppError(415,"BAD_PDF","Choose an unlocked PDF receipt with 1–10 pages.")}
  } else if (!(mime.data === "image/png" ? png : jpeg))
    throw new AppError(415, "UNSUPPORTED_MEDIA", "Image type mismatch.")
  retain?.({mime:mime.data,bytes:image})
  try {
    return await replay({kind:pdf?"pdf":"image",bytes:image})
  } catch(e) {
    if (!(e instanceof AppError && e.code==="CACHE_MISS" && allowLive)) throw e
  }
  return extractLive({ kind:"photo",mime:mime.data,bytes:image })
}
