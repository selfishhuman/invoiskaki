import { handle, json } from "@/lib/http"
import { withStore } from "@/lib/store"
export function GET(
  _: Request,
  { params }: { params: Promise<{ uuid: string }> },
) {
  return handle(async () => {
    const { uuid } = await params
    return json(withStore((s) => s.details(uuid)))
  })
}
