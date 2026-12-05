"use client"
import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"
import { DraftRecord, SellerProfile, Validation } from "@/lib/schemas"

import { explainIssue, fixLabel } from "@/lib/explain"
import { RequestPanel } from "./request-panel"
import { ReviewTools } from "./review-tools"
export function DraftCheck({
  record,
  lang,
  onFresh,
  submit,
  canSubmit,
  onReviewBusy,
  onReviewed,
  children,
}: {
  record: DraftRecord
  lang: "ms" | "en"
  onFresh: (r: DraftRecord) => void
  submit: () => void
  canSubmit: boolean
  onReviewBusy: (v: boolean) => void
  onReviewed: (r: DraftRecord) => void
  children: ReactNode
}) {
  const [result, set] = useState<Validation>(),
    [failed, fail] = useState(false)
  const [retry, again] = useState(0)
  useEffect(() => {
    const ac = new AbortController()
    async function run() {
      const s = await fetch("/api/seller", {
        cache: "no-store",
        signal: ac.signal,
      })
      if (!s.ok) throw Error()
      const seller = SellerProfile.parse(await s.json())
      const r = await fetch("/api/validate", {
        method: "POST",
        signal: ac.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draft: record.draft,
          confirmed: record.confirmed,
          seller,
        }),
      })
      if (!r.ok) throw Error()
      const next = Validation.parse(await r.json())
      if (!ac.signal.aborted) set(next)
    }
    set(undefined)
    fail(false)
    run().catch(() => {
      if (!ac.signal.aborted) fail(true)
    })
    return () => ac.abort()
  }, [record, retry])
  const bm = lang === "ms"
  const consolidationOnly = result?.route === "consolidation" &&
    !result.issues.some((issue) => issue.severity === "error" || issue.code === "LOW_CONFIDENCE")
  const requestFields = result?.requestFields ?? []
  const requestLabels = requestFields.map((field) => field === "buyer.tin" ? "TIN" : "BRN").join(" & ")
  return (
    <>
      {requestLabels && <p className="review-warning" role="status">
        <span aria-hidden="true">⚠</span>{" "}{bm ? "Maklumat syarikat diperlukan · " : "Missing or invalid corporate "}{requestLabels}
      </p>}
      {result?.ready && <p className="review-ready" role="status">{bm ? "Sedia untuk hantar demo" : "Ready to submit demo"}</p>}
      {children}
      <details className="card review-validation" open={!result || (!result.ready && !requestFields.length)}>
        <summary>
          {failed ? (bm ? "Semakan gagal." : "Check unavailable.")
            : !result ? (bm ? "Menyemak…" : "Checking…")
            : result.ready ? (bm ? "Sedia untuk langkah seterusnya." : "Ready for the next step.")
            : consolidationOnly ? (bm ? "Layak untuk penyatuan sahaja." : "Eligible for consolidation only.")
            : (bm ? "Semakan diperlukan." : "Review required.")}
        </summary>
        {result?.route === "consolidation" && (
          <Link className="back" href="/consolidation">{bm ? "Senarai penyatuan" : "Consolidation queue"} →</Link>
        )}
        {result?.issues.map((i, index) => (
          <div className="row" key={i.code + "-" + i.field + "-" + index}>
            <div>
              <strong>{explainIssue(i, lang).text}</strong>
              <small>
                {bm
                  ? { error: "Ralat", warning: "Amaran", info: "Maklumat" }[
                      i.severity
                    ]
                  : i.severity}{" "}
                · {i.field} · {i.code} · {i.rule}
              </small>
              {fixLabel(i, lang) && (
                <small>
                  {bm ? "Cadangan" : "Suggested fix"} · {fixLabel(i, lang)}
                </small>
              )}
            </div>
          </div>
        ))}
        <button type="button" onClick={() => again((n) => n + 1)}>
          {bm ? "Semak semula" : "Recheck draft"}
        </button>
      </details>
      {result && (
        <ReviewTools
          record={record}
          result={result}
          lang={lang}
          enabled={canSubmit}
          onBusy={onReviewBusy}
          onSaved={onReviewed}
          renderActions={(edit) =>
            requestFields.length ? (
              <RequestPanel
                record={record}
                fields={requestFields}
                lang={lang}
                onFresh={onFresh}
                edit={edit}
              />
            ) : (
              <div className="review-action-dock">
                {edit}
                {result.ready && (
                  <button
                    type="button"
                    className="primary"
                    onClick={submit}
                    disabled={!canSubmit}
                  >
                    {record.retryOf !== undefined
                      ? bm ? "Cuba semula penghantaran demo" : "Retry demo submission"
                      : bm ? "Hantar demo" : "Submit demo"}
                  </button>
                )}
              </div>
            )
          }
        />
      )}
    </>
  )
}
