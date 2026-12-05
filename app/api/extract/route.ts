import { handle, json } from "@/lib/http"
import { extractRequest } from "@/lib/extract/request"

export function POST(request: Request) {
  return handle(async () => json(await extractRequest(request)))
}
