"use client"
import { useState, type ReactNode } from "react"
import { z } from "zod"
import { ExplainResult, type Issue, type OrderDraft } from "@/lib/schemas"
import { explainIssue, fixLabel } from "@/lib/explain"
import { savedOrderValue } from "@/lib/explain/fields"
import { api } from "./client"
import { useLive } from "./use-live"
const output = ExplainResult.extend({ mode: z.enum(["live", "template"]) })
export function ExplanationButton({
  issues,
  draft,
  lang,
  renderAction,
}: {
  draft: OrderDraft
  issues: Issue[]
  lang: "en" | "ms"
  renderAction: (issue: Issue) => ReactNode
}) {
  const live = useLive(),
    bm = lang === "ms"
  const [result, set] = useState<z.infer<typeof output>>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(false)
  if (!issues.length) return null
  async function explain() {
    wait(true)
    fail(false)
    set(undefined)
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
      {live && <button type="button" disabled={busy} onClick={explain}>
        {busy
          ? bm
            ? "Memuatkan…"
            : "Loading…"
          : bm
            ? "Terangkan semakan dengan OpenAI"
            : "Explain checks with OpenAI"}
      </button>}
      <div role="status">
        {(error || result?.mode === "template") &&
          (bm
            ? "Panduan luar talian digunakan."
            : "Using the offline guidance.")}
        {result?.mode === "live" && (bm ? "Panduan OpenAI dipaparkan di bawah." : "OpenAI guidance is shown below.")}
      </div>
      {issues.some((i) => i.code === "LOW_CONFIDENCE") && (
        <p>{bm ? "Peratus ini menunjukkan medan yang perlu disemak. Sahkan setiap nilai dengan pesanan asal." : "These percentages flag values for review. Check each one against the original order."}</p>
      )}
      {issues.map((issue, index) => {
        const saved = issue.code === "LOW_CONFIDENCE" ? savedOrderValue(issue.field, draft) : undefined
        const explanation = result?.explanations[index]
        const text = !error && explanation?.field === issue.field && explanation.code === issue.code
          ? explanation.text : explainIssue(issue, lang).text
        const fix = fixLabel(issue, lang)
        return (
          <div className="row check-issue" data-severity={issue.severity} key={issue.code + "-" + issue.field + "-" + index}>
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              {issue.severity === "error" && <span className="blocker-label">
                {issue.code === "MISSING_BUYER_TIN"
                  ? (bm ? "TIN syarikat belum diisi" : "Missing company TIN")
                  : (bm ? "Menghalang penghantaran" : "Blocks submission")}
              </span>}
              <strong>{text}</strong>
              {saved !== undefined && <p>{bm ? "Nilai dalam draf" : "Value in draft"} · {saved}</p>}
              {fix && <small>{bm ? "Cadangan" : "Suggested fix"} · {fix}</small>}
              {renderAction(issue)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
