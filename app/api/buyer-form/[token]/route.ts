import { body, handle, json } from "@/lib/http"
import { BuyerReply } from "@/lib/schemas"
import { withStore } from "@/lib/store"
type Context = { params: Promise<{ token: string }> }
export function GET(_: Request, { params }: Context) {
  return handle(async () => {
    const { token } = await params
    return json(withStore((s) => s.buyerContext(token)))
  })
}
export function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const { token } = await params,
      input = await body(request, BuyerReply)
    return json(withStore((s) => s.buyerReply(token, input)))
  })
}
