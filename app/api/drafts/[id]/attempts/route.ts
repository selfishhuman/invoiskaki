import { draftId, handle, json } from "@/lib/http"
import { withStore } from "@/lib/store"
export function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id)
    return json(withStore((s) => s.attempts(id)))
  })
}
