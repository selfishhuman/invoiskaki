import { body, handle, json } from "@/lib/http"
import { CreateDraft } from "@/lib/schemas"
import { withStore } from "@/lib/store"

export function GET() {
  return handle(() => json(withStore((s) => s.list())))
}
export function POST(request: Request) {
  return handle(async () => {
    const input = await body(request, CreateDraft)
    return json(
      withStore((s) => s.create(input)),
      201,
    )
  })
}
