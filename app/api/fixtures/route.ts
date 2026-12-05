import { fixtures } from "@/lib/fixtures"
import { handle, json } from "@/lib/http"

export function GET() {
  return handle(async () => json(await fixtures()))
}
