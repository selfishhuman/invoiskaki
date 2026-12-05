"use client"
import { useEffect, useState } from "react"
import { DraftRecord, SellerProfile, Validation } from "@/lib/schemas"

import { explainIssue, fixLabel } from "@/lib/explain"
import { ExplanationButton } from "./explanation-button"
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
}: {
  record: DraftRecord
  lang: "ms" | "en"
  onFresh: (r: DraftRecord) => void
  submit: () => void
  canSubmit: boolean
  onReviewBusy: (v: boolean) => void
  onReviewed: (r: DraftRecord) => void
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
  return (
    <section className="card" style={{ marginTop: 16 }} aria-live="polite">
      <h2>{bm ? "Semakan draf tersimpan" : "Saved draft checks"}</h2>
      <p>
        {failed
          ? bm
            ? "Semakan gagal."
            : "Check unavailable."
          : !result
            ? bm
              ? "Menyemak…"
              : "Checking…"
            : result.ready
              ? bm
                ? "Sedia untuk langkah seterusnya."
                : "Ready for the next step."
              : result.route === "consolidation" &&
                  !result.issues.some(
                    (i) =>
                      i.severity === "error" || i.code === "LOW_CONFIDENCE",
                  )
                ? bm
                  ? "Layak untuk penyatuan sahaja."
                  : "Eligible for consolidation only."
                : bm
                  ? "Semakan diperlukan."
                  : "Review required."}
      </p>
      {result && (
        <ExplanationButton
          key={lang + record.revision + JSON.stringify(result.issues)}
          issues={result.issues}
          lang={lang}
        />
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
      {result?.ready && (
        <button
          type="button"
          className="primary"
          onClick={submit}
          disabled={!canSubmit}
        >
          {record.retryOf !== undefined
            ? bm
              ? "Cuba semula penghantaran demo"
              : "Retry demo submission"
            : bm
              ? "Hantar demo"
              : "Submit demo"}
        </button>
      )}
      {result && (
        <ReviewTools
          record={record}
          result={result}
          lang={lang}
          enabled={canSubmit}
          onBusy={onReviewBusy}
          onSaved={onReviewed}
        />
      )}
      {!!result?.requestFields.length && record.status === "draft" && (
        <RequestPanel
          record={record}
          fields={result.requestFields}
          lang={lang}
          onFresh={onFresh}
        />
      )}
    </section>
  )
}
