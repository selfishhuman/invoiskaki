import { z } from "zod"
import { draftId, handle, json, failure } from "@/lib/http"
import { withStore } from "@/lib/store"
export function GET(
  _: Request,
  { params }: { params: Promise<{ id: string; revision: string }> },
) {
  return handle(async () => {
    const p = await params,
      id = draftId(p.id),
      v = z.coerce.number().int().positive().safeParse(p.revision)
    if (!v.success) return failure(400, "INVALID_REVISION", "Invalid revision.")
    return json(withStore((s) => s.archived(id, v.data)))
  })
}
