import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { AppError } from "../errors"
import { fixtures } from "../fixtures"
import { ExtractResult } from "../schemas"

type Input =
  { kind: "text"; text: string } | { kind: "image" | "pdf"; bytes: Uint8Array }
export function cacheKey(input: Input): string {
  const hash = createHash("sha256")
  if (input.kind === "text")
    hash
      .update("text:")
      .update(input.text.replace(/\r\n?/g, "\n").trim(), "utf8")
  else hash.update(input.kind+":").update(input.bytes)
  return hash.digest("hex").slice(0, 32)
}
async function buildIndex() {
  const byKey = new Map<string, ExtractResultType>()
  const byId = new Map<string, string>()
  for (const sample of await fixtures()) {
    const raw = await readFile(
      path.join(process.cwd(), "fixtures", sample.input.file),
    )
    const key = cacheKey(
      sample.input.kind === "text"
        ? { kind: "text", text: raw.toString("utf8") }
        : { kind: "image", bytes: raw },
    )
    if (byKey.has(key) || byId.has(sample.id))
      throw new Error("Duplicate demo cache entry")
    byId.set(sample.id, key)
    byKey.set(
      key,
      ExtractResult.parse({
        draft: sample.draft,
        derivedFields: sample.derivedFields,
      }),
    )
  }
  const pdfKey=cacheKey({kind:"pdf",bytes:await readFile(path.join(process.cwd(),"fixtures","04-receipt.pdf"))})
  byKey.set(pdfKey,byKey.get(byId.get("04-handwritten-receipt")!)!)
  return { byKey, byId }
}
type ExtractResultType = ReturnType<typeof ExtractResult.parse>
let index: ReturnType<typeof buildIndex> | undefined
export async function replay(input: Input | { kind: "fixture"; id: string }) {
  // Cache only bundled synthetic inputs. Never add private uploads to the shared replay cache.
  index ??= buildIndex().catch((error) => {
    index = undefined
    throw error
  })
  const { byId, byKey } = await index
  const key = input.kind === "fixture" ? byId.get(input.id) : cacheKey(input)
  const hit = key && byKey.get(key)
  if (!hit)
    throw new AppError(
      503,
      "CACHE_MISS",
      "No matching demo order. Choose a sample, paste its original text or upload the original sample receipt.",
    )
  return ExtractResult.parse(hit)
}
