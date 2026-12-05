import { body, draftId, handle, json } from "@/lib/http"
import { UpdateDraft } from "@/lib/schemas"
import { withStore } from "@/lib/store"

type Context = { params: Promise<{ id: string }> }
export function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const id = draftId((await params).id)
    return json(withStore((s) => s.get(id)))
  })
}
export function PUT(request: Request, { params }: Context) {
  return handle(async () => {
    const id = draftId((await params).id)
    const input = await body(request, UpdateDraft)
    return json(withStore((s) => s.update(id, input)))
  })
}
