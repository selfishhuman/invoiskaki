import { z } from "zod"
import { AppError } from "../errors"

// Only server routes import this module. Never export credentials or provider bodies.
export const liveEnabled = () =>
  process.env.DEMO_CACHE === "0" &&
  !!process.env.OPENAI_API_KEY &&
  process.env.NODE_ENV !== "test"
export const unavailableAI = () =>
  new AppError(
    503,
    "AI_UNAVAILABLE",
    "Live capture unavailable. Choose an offline sample or try again.",
  )
export function deadline() {
  const ms = Number(process.env.OPENAI_TIMEOUT_MS || 25000)
  return AbortSignal.timeout(
    Number.isFinite(ms) ? Math.max(1000, Math.min(60000, ms)) : 25000,
  )
}
export async function post(
  path: "responses" | "audio/transcriptions",
  body: string | FormData,
  signal: AbortSignal,
) {
  if (!liveEnabled()) throw unavailableAI()
  try {
    const res = await fetch("https://api.openai.com/v1/" + path, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        Authorization: "Bearer " + process.env.OPENAI_API_KEY,
        ...(typeof body === "string"
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body,
    })
    if (!res.ok)
      throw new AppError(
        503,
        res.status === 429 ? "AI_LIMIT" : "AI_UNAVAILABLE",
        "OpenAI is unavailable. Offline samples remain available.",
      )
    return (await res.json()) as unknown
  } catch (err) {
    if (err instanceof AppError) throw err
    throw unavailableAI()
  }
}
type Part =
  | { type: "input_file"; filename: string; file_data: string }
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail: "high" }
const envelope = z.object({
  status: z.literal("completed"),
  output: z.array(
    z.object({
      type: z.string(),
      content: z
        .array(z.object({ type: z.string(), text: z.string().optional() }))
        .optional(),
    }),
  ),
})
export async function structured<T extends z.ZodType>(
  name: string,
  schema: T,
  instructions: string,
  content: Part[],
  signal: AbortSignal,
) {
  const { $schema: _dialect, ...format } = z.toJSONSchema(schema)
  const response = await post(
    "responses",
    JSON.stringify({
      model: process.env.OPENAI_CAPTURE_MODEL || "gpt-4.1-mini",
      store: false,
      instructions,
      input: [{ role: "user", content }],
      max_output_tokens: 5000,
      text: {
        format: { type: "json_schema", name, strict: true, schema: format },
      },
    }),
    signal,
  )
  try {
    const parts = envelope
      .parse(response)
      .output.filter((x) => x.type === "message")
      .flatMap((x) => x.content ?? [])
    if (parts.length !== 1 || parts[0].type !== "output_text")
      throw unavailableAI()
    return schema.parse(JSON.parse(parts[0].text ?? "")) as z.output<T>
  } catch {
    throw unavailableAI()
  }
}
