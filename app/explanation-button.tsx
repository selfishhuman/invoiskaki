"use client"
import { useState } from "react"
import { z } from "zod"
import { ExplainResult, type Issue } from "@/lib/schemas"
import { api } from "./client"
import { useLive } from "./use-live"
const output = ExplainResult.extend({ mode: z.enum(["live", "template"]) })
export function ExplanationButton({
  issues,
  lang,
}: {
  issues: Issue[]
  lang: "en" | "ms"
}) {
  const live = useLive(),
    bm = lang === "ms"
  const [result, set] = useState<z.infer<typeof output>>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(false)
  if (!live || !issues.length) return null
  async function explain() {
    wait(true)
    fail(false)
    try {
      set(
        await api("explain", output, "POST", { issues, lang }, undefined, true),
      )
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={explain}>
        {busy
          ? bm
            ? "Memuatkan…"
            : "Loading…"
          : bm
            ? "Terangkan semakan dengan OpenAI"
            : "Explain checks with OpenAI"}
      </button>
      <div role="status">
        {(error || result?.mode === "template") &&
          (bm
            ? "Panduan luar talian digunakan."
            : "Using the offline guidance.")}
        {result && (
          <ul>
            {result.explanations.map((e, i) => (
              <li key={i}>{e.text}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
