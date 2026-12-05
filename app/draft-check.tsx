"use client"
import { useEffect, useState } from "react"
import { DraftRecord, SellerProfile, Validation } from "@/lib/schemas"

const ms: Record<string, string> = {
  MISSING_BUYER_TIN: "TIN syarikat diperlukan",
  MISSING_BUYER_BRN: "Nombor pendaftaran syarikat diperlukan",
  INVALID_TIN_FORMAT: "Semak TIN pembeli",
  OVER_10K_INDIVIDUAL: "Jumlah melebihi RM10,000. Semak pengenalan pembeli",
  INDIVIDUAL_ONLY_ACTIVITY: "Aktiviti ini memerlukan pengenalan pembeli",
  TOTAL_MISMATCH: "Jumlah tercatat tidak sepadan dengan butiran pesanan",
  ISSUANCE_WINDOW_EXCEEDED: "Semak masa invois dalam tempoh 72 jam",
  MISSING_REQUIRED_FIELD: "Semak maklumat pada medan ini",
  LOW_CONFIDENCE: "Sahkan nilai yang dibaca",
  USE_GENERAL_TIN: "Sahkan penggunaan TIN am bersama nombor pengenalan",
  CONSOLIDATION_ALLOWED: "Pesanan ini boleh disatukan dalam demo",
  TAX_TYPE_MISMATCH: "Semak jenis atau jumlah cukai",
  INVALID_CODE: "Semak kod rujukan",
}
export function DraftCheck({
  record,
  lang,
}: {
  record: DraftRecord
  lang: "ms" | "en"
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
      {result?.issues.map((i) => (
        <div className="row" key={i.code + "-" + i.field}>
          <div>
            <strong>{bm ? ms[i.code] : i.message}</strong>
            <small>
              {bm
                ? { error: "Ralat", warning: "Amaran", info: "Maklumat" }[
                    i.severity
                  ]
                : i.severity}{" "}
              · {i.field} · {i.code}
            </small>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => again((n) => n + 1)}>
        {bm ? "Semak semula" : "Recheck draft"}
      </button>
    </section>
  )
}
