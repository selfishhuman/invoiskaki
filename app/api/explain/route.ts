import { explainIssue } from "@/lib/explain"
import { body, handle, json } from "@/lib/http"
import { ExplainInput, ExplainResult } from "@/lib/schemas"

export function POST(request: Request) {
  return handle(async () => {
    const { issues, lang } = await body(request, ExplainInput)
    return json(
      ExplainResult.parse({
        explanations: issues.map((issue) => explainIssue(issue, lang)),
      }),
    )
  })
}
