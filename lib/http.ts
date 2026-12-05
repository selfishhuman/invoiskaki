import { z } from "zod"
import { ApiError } from "./schemas"
import { AppError } from "./errors"

export function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  })
}
export function failure(status: number, code: string, message: string) {
  return json(ApiError.parse({ error: { code, message } }), status)
}
export async function handle(work: () => Response | Promise<Response>) {
  try {
    return await work()
  } catch (error) {
    if (error instanceof AppError) {
      const response = failure(error.status, error.code, error.message)
      if (error.retryAfter !== undefined)
        response.headers.set("Retry-After", String(error.retryAfter))
      return response
    }
    return failure(
      500,
      "INTERNAL",
      "The demo could not load or save this record.",
    )
  }
}
export async function body<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.output<T>> {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new AppError(415, "JSON_REQUIRED", "Send application/json.")
  const parsed = schema.safeParse(await request.json().catch(() => undefined))
  if (!parsed.success)
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Check the request fields and try again.",
    )
  return parsed.data
}
export function draftId(value: string) {
  if (!z.uuid().safeParse(value).success)
    throw new AppError(400, "INVALID_ID", "Invalid draft ID.")
  return value
}
export function unavailable() {
  return failure(
    503,
    "NOT_IMPLEMENTED",
    "This feature is unavailable in the local demo. Nothing was submitted.",
  )
}
