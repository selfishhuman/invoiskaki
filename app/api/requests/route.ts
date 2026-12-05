import { handle, json } from "@/lib/http"
import { withStore } from "@/lib/store"
export function GET() {
  return handle(async () => json(withStore((s) => s.requestHistory())))
}
