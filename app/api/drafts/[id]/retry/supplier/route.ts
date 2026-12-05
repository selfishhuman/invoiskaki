import { body, draftId, handle, json } from "@/lib/http"
import { RetrySupplierInput } from "@/lib/schemas"
import { withStore } from "@/lib/store"
export function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      input = await body(req, RetrySupplierInput)
    return json(withStore((s) => s.correctSupplier(id, input)))
  })
}
