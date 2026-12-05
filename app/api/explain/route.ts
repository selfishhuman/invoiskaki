import { explainLive } from "@/lib/explain/live"
import { body, handle, json } from "@/lib/http"
import { ExplainInput, ExplainResult } from "@/lib/schemas"

export function POST(request: Request) {
  return handle(async () => {
    const { issues, lang } = await body(request, ExplainInput)
    const allow = request.headers.get("x-invoiskaki-live") === "1"
    const result = await explainLive(issues, lang, allow)
    return json({
      ...ExplainResult.parse({ explanations: result.explanations }),
      ...(allow ? { mode: result.mode } : {}),
    })
  })
}
