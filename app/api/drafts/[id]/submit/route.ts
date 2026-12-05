import { body, draftId, failure, handle, json } from "@/lib/http"
import { SubmitInput } from "@/lib/schemas"
import { withStore } from "@/lib/store"
export function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      { revision } = await body(req, SubmitInput)
    const result = withStore((s) => s.submit(id, revision))
    return result.status === "submitted"
      ? json(result, 202)
      : failure(
          422,
          result.reason ?? "MOCK_REJECTED",
          "The local simulator rejected this document. Reopen the saved result.",
        )
  })
}
