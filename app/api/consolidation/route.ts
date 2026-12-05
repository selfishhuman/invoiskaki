import { MonthlyBatchInput, SaveDailySale } from "@/lib/batch"
import { body, handle, json } from "@/lib/http"
import { withStore } from "@/lib/store"

export const dynamic = "force-dynamic"
export const GET = () => handle(() => json(withStore((store) => store.queue())))
export const PUT = (req: Request) => handle(async () => {
  const input = await body(req, SaveDailySale)
  return json(withStore((store) => store.saveDailySale(input)))
})
export const POST = (req: Request) => handle(async () => {
  const input = await body(req, MonthlyBatchInput)
  const result = withStore((store) => store.submitBatch(input))
  return json(result, result.status === "submitted" ? 202 : 200)
})
