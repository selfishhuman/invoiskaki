import { body, draftId, handle, json } from "@/lib/http"
import { SubmitInput } from "@/lib/schemas"
import { withStore } from "@/lib/store"
export function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      { revision } = await body(req, SubmitInput)
    return json(withStore((s) => s.reopenRejected(id, revision)))
  })
}
