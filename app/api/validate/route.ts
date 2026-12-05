import { body, handle, json } from "@/lib/http"
import { assess } from "@/lib/rules"
import { ValidateInput, Validation } from "@/lib/schemas"

export function POST(request: Request) {
  return handle(async () => {
    const { draft, seller, confirmed } = await body(request, ValidateInput)
    return json(Validation.parse(assess(draft, seller, new Date(), confirmed)))
  })
}
