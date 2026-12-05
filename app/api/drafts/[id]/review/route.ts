import { body, draftId, handle, json } from "@/lib/http"
import { ReviewAction } from "@/lib/schemas"
import { withStore } from "@/lib/store"
export function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      action = await body(req, ReviewAction)
    return json(withStore((s) => s.review(id, action)))
  })
}
