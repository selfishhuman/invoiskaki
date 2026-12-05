import { body, draftId, handle, json } from "@/lib/http"
import { RequestInput, RevokeInput } from "@/lib/schemas"
import { withStore } from "@/lib/store"
export function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      input = await body(request, RequestInput)
    return json(
      withStore((s) => s.createRequest(id, input)),
      201,
    )
  })
}
export function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      input = await body(request, RevokeInput)
    return json(withStore((s) => s.revokeRequest(id, input)))
  })
}
