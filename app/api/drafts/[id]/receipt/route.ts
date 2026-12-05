import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { draftId, handle, failure } from "@/lib/http"
import { withStore } from "@/lib/store"
export function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id)
    if (!withStore((s) => s.get(id).capture?.receipt04))
      return failure(404, "NO_RECEIPT", "No retained example receipt.")
    return new Response(
      new Uint8Array(
        await readFile(
          join(process.cwd(), "fixtures", "04-handwritten-receipt.png"),
        ),
      ),
      {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    )
  })
}
