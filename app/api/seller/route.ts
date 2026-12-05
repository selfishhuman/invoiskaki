import { body, handle, json } from "@/lib/http"
import { SellerPatch } from "@/lib/schemas"
import { withStore } from "@/lib/store"

export function GET() {
  return handle(() => json(withStore((s) => s.seller())))
}
export function PATCH(request: Request) {
  return handle(async () => {
    const patch = await body(request, SellerPatch)
    return json(withStore((s) => s.patchSeller(patch)))
  })
}
