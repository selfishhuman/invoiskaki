import { liveEnabled } from "@/lib/extract/provider"
import { json } from "@/lib/http"
export const dynamic = "force-dynamic"
export function GET() {
  return json({ live: liveEnabled() })
}
