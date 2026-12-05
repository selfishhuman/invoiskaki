"use client"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { DraftRecord, SubmissionStatus } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { api, useResource } from "./client"
import { LoadState, useShell } from "./shell"
import { DraftCheck } from "./draft-check"
import { copy } from "./copy"
import { OriginalReceipt } from "./original-receipt"
import { PdfPreview } from "./pdf-preview"
import { AttemptTrail, reasonHint } from "./rejected-attempts"
const amount = (v?: number) => (v === undefined ? "—" : formatRM(v))
export function Review({ id }: { id: string }) {
  const r = useResource("drafts/" + encodeURIComponent(id), DraftRecord)
  const { bm } = useShell()
  return (
    <section className="detail">
      <Link href="/invoices" className="back" scroll={false}>
        ← {bm ? "Semua invois" : "All invoices"}
      </Link>
      {r.data?.batchId ? <section className="card"><h1>{r.data.invoiceNo}</h1><OriginalReceipt record={r.data} bm={bm}/><p>{bm ? "Pesanan ini termasuk dalam invois penyatuan." : "This order is included in a consolidated invoice."}</p><Link href={"/review/"+r.data.batchId}>{bm ? "Lihat kelompok" : "View batch"} →</Link></section> : r.data ? <Editor key={id} initial={r.data} /> : <LoadState {...r} />}
    </section>
  )
}
function Editor({ initial }: { initial: DraftRecord }) {
  const { lang, bm } = useShell(),
    t = copy[lang]
  const [record, setRecord] = useState(initial),
    [name, setName] = useState(initial.draft.buyer.name ?? ""),
    [busy, load] = useState(false),
    [message, notify] = useState<"stale" | "savedOk" | "error">()
  const d = record.draft
  const locked = record.status !== "draft"
  const [reviewing, setReviewing] = useState(false)
  const sending = useRef(false)
  const [submitError, setSubmitError] = useState("")
  const [attempt, retryStatus] = useState(0)
  const title = {
    draft: t.draft,
    submitted: bm
      ? "Dihantar · Menunggu semakan demo"
      : "Submitted · Awaiting simulator",
    valid: bm ? "Sah dalam simulasi" : "Mock valid",
    invalid: record.snapshot?.uuid
      ? bm
        ? "Tidak sah dalam simulasi"
        : "Mock invalid"
      : bm
        ? "Ditolak semasa penerimaan simulator"
        : "Rejected by simulator at receipt",
    cancelled: bm ? "Dibatalkan" : "Cancelled",
  }[record.status]
  useEffect(() => {
    if (record.status !== "submitted") return
    const ac = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function check() {
      try {
        const s = await api(
          "drafts/" + record.id + "/status",
          SubmissionStatus,
          "GET",
          undefined,
          ac.signal,
        )
        if (ac.signal.aborted) return
        if (s.status === "submitted") {
          timer = setTimeout(() => void check(), 800)
          return
        }
        const fresh = await api(
          "drafts/" + record.id,
          DraftRecord,
          "GET",
          undefined,
          ac.signal,
        )
        if (!ac.signal.aborted) {
          setRecord(fresh)
          setSubmitError("")
        }
      } catch {
        if (!ac.signal.aborted) setSubmitError("STATUS")
      }
    }
    void check()
    return () => {
      clearTimeout(timer)
      ac.abort()
    }
  }, [record.id, record.status, attempt])
  async function submit() {
    if (
      locked ||
      busy ||
      reviewing ||
      sending.current ||
      name !== (d.buyer.name ?? "")
    )
      return
    sending.current = true
    load(true)
    setSubmitError("")
    try {
      await api("drafts/" + record.id + "/submit", SubmissionStatus, "POST", {
        revision: record.revision,
      })
      setRecord(await api("drafts/" + record.id, DraftRecord))
    } catch (e) {
      const code = e instanceof Error ? e.message : "ERROR"
      // A 422 at intake can already have a saved rejection. A lost response may also have succeeded.
      try {
        const fresh = await api("drafts/" + record.id, DraftRecord)
        if (fresh.revision > record.revision) {
          setRecord(fresh)
          setName(fresh.draft.buyer.name ?? "")
          setSubmitError(fresh.status === "draft" ? code : "")
        } else setSubmitError(code)
      } catch {
        setSubmitError(code)
      }
    } finally {
      sending.current = false
      load(false)
    }
  }
  const onFresh = useCallback(
    (next: DraftRecord) => {
      // Leave the seller's unsaved edit and its base revision intact for conflict handling.
      if (
        busy ||
        reviewing ||
        name !== (record.draft.buyer.name ?? "") ||
        next.revision <= record.revision
      )
        return
      setRecord(next)
      setName(next.draft.buyer.name ?? "")
    },
    [name, busy, record, reviewing],
  )
  async function reopen() {
    if (sending.current || busy || record.status !== "invalid") return
    sending.current = true
    load(true)
    setSubmitError("")
    try {
      const next = await api(
        "drafts/" + record.id + "/retry",
        DraftRecord,
        "POST",
        { revision: record.revision },
      )
      setRecord(next)
      setName(next.draft.buyer.name ?? "")
      notify(undefined)
    } catch {
      setSubmitError("REOPEN")
    } finally {
      sending.current = false
      load(false)
    }
  }
  async function save() {
    load(true)
    notify(undefined)
    try {
      const next = await api("drafts/" + record.id, DraftRecord, "PUT", {
        revision: record.revision,
        draft: { ...d, buyer: { ...d.buyer, name } },
        confirmed: record.confirmed,
      })
      setRecord(next)
      setName(next.draft.buyer.name ?? "")
      notify("savedOk")
    } catch (e) {
      notify(
        e instanceof Error && e.message === "STALE_REVISION"
          ? "stale"
          : "error",
      )
    } finally {
      load(false)
    }
  }
  return (
    <>
      <div className="eyebrow">{bm ? "02 / SEMAK" : "02 / CHECK"}</div>
      <div className="review-heading"><div>
      <h1 className="doc-route-key">{record.invoiceNo}</h1>
      <div className="review-buyer">{d.buyer.name || t.unknown}</div>
      </div>
      <PdfPreview
        id={record.id}
        bm={bm}
        valid={record.status === "valid"}
        disabled={busy || name !== (d.buyer.name ?? "")}
      />
      </div>
      {record.batch && <section className="card"><h2>{bm?"Invois penyatuan":"Consolidated invoice"}</h2><p>{record.batch.month} · {record.batch.orders.length} {bm?"pesanan":"orders"} · {amount(record.draft.totals.total)}</p><details><summary>{bm?"Pesanan terpilih":"Selected orders"}</summary>{record.batch.orders.map(m=><p key={m.id}><Link href={"/review/"+m.id}>{m.invoiceNo}</Link> · {amount(m.total)}</p>)}</details><Link href="/consolidation">{bm?"Senarai penyatuan":"Consolidation queue"} →</Link></section>}
      <p className="record-meta">
        {title} ·{" "}
        {new Intl.DateTimeFormat(bm ? "ms-MY" : "en-MY", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kuala_Lumpur",
        }).format(new Date(record.updatedAt))}
      </p>
      {submitError && (
        <p className="notice" role="alert">
          {submitError === "UNCHANGED_RETRY"
            ? bm
              ? "Data invois masih sama. Betulkan butiran yang ditolak sebelum mencuba semula."
              : "The invoice data is unchanged. Correct the rejected details before retrying."
            : submitError === "REOPEN"
              ? bm
                ? "Gagal membuka semakan. Muat semula invois semasa."
                : "Could not open the correction. Reload the current invoice."
              : submitError === "STATUS"
                ? bm
                  ? "Gagal menyemak status."
                  : "Could not check the simulator status."
                : bm
                  ? "Tidak dapat mengesahkan penghantaran. Muat semula untuk menyemak status dan draf tersimpan."
                  : "Submission could not be confirmed. Reload to check the status and saved draft."}
        </p>
      )}
      {locked && <OriginalReceipt record={record} bm={bm}/>}
      {record.retryOf !== undefined && <AttemptTrail record={record} />}
      <div className="review-summary-strip">
        <div><small>{bm ? "Jumlah perlu dibayar" : "Total payable"}</small><strong>{amount(d.totals.total)}</strong></div>
        <a href="#review-checks">{locked ? (bm ? "Lihat status" : "View status") : (bm ? "Lihat semakan draf" : "View draft checks")} ↓</a>
      </div>
      <div className="review-columns">
      <div className="review-checks" id="review-checks" tabIndex={-1}>
      {locked ? (
        <section className="card" aria-live="polite">
          <h2>{title}</h2>
          <p>
            {bm
              ? "Simulasi tempatan sahaja. Tiada penghantaran rasmi."
              : "Local simulation only. No official filing."}
          </p>
          {record.snapshot?.uuid && (
            <p>
              {bm ? "Rujukan simulasi" : "Simulator reference"} ·{" "}
              {record.snapshot.uuid}
            </p>
          )}
          {record.status === "invalid" && record.snapshot?.submissionUID && (
            <p>
              {bm ? "Rujukan penghantaran" : "Submission reference"} ·{" "}
              {record.snapshot.submissionUID}
            </p>
          )}
          {record.snapshot?.validatedAt && (
            <p>
              {bm ? "Masa semakan" : "Checked at"} ·{" "}
              {new Date(record.snapshot.validatedAt).toLocaleString(
                bm ? "ms-MY" : "en-MY",
                { timeZone: "Asia/Kuala_Lumpur" },
              )}{" "}
              MYT
            </p>
          )}
          {record.snapshot?.mockReason && (
            <p>
              {bm ? "Sebab" : "Reason"} · {record.snapshot.mockReason}
            </p>
          )}
          {record.status === "invalid" && !record.batch && (
            <>
              <p>{reasonHint(record.snapshot?.mockReason, bm)}</p>
              <p>
                {bm
                  ? "Buka semakan boleh edit dengan nombor invois yang sama. Keputusan asal dan PDF akan disimpan."
                  : "Open an editable revision with the same invoice number. The original result and PDF will be kept."}
              </p>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={reopen}
              >
                {bm ? "Betulkan invois ditolak" : "Correct rejected invoice"}
              </button>
            </>
          )}
          {record.status === "submitted" && (
            <button
              onClick={() => {
                setSubmitError("")
                retryStatus((v) => v + 1)
              }}
            >
              {bm ? "Semak status" : "Check status"}
            </button>
          )}
        </section>
      ) : (
        <DraftCheck
          key={record.revision}
          record={record}
          lang={lang}
          onFresh={onFresh}
          submit={submit}
          canSubmit={!busy && !reviewing && name === (d.buyer.name ?? "")}
          onReviewBusy={setReviewing}
          onReviewed={(next) => {
            setRecord(next)
            setName(next.draft.buyer.name ?? "")
            notify("savedOk")
            setSubmitError("")
          }}
        />
      )}
      </div>
      <div className="review-document">
      {record.capture?.receipt04 && !record.capture?.receiptMime && <figure className="review-receipt"><figcaption>{bm ? "Resit asal" : "Original receipt"}</figcaption><img src={"/api/drafts/" + encodeURIComponent(record.id) + "/receipt"} alt={bm ? "Resit tulisan tangan" : "Handwritten order receipt"}/></figure>}
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <header className="document-heading"><span>{bm ? "Butiran invois" : "Invoice details"}</span><strong>{record.invoiceNo}</strong></header>
        <label>
          {t.buyer}
          <input
            value={name}
            maxLength={500}
            disabled={busy || locked}
            onChange={(e) => {
              setName(e.target.value)
              notify(undefined)
            }}
          />
        </label>
        {message && (
          <p className="notice" role="status">
            {t[message]}
          </p>
        )}
        <h2>{t.lines}</h2>
        {d.lines.map((l, i) => (
          <div className="row" key={i}>
            <span>{l.description}</span>
            <span>
              {l.qty ?? "—"} × {amount(l.unitPrice)}
            </span>
          </div>
        ))}
        <div className="row total">
          <strong>{t.total}</strong>
          <strong>{amount(d.totals.total)}</strong>
        </div>
        {record.derivedFields.includes("totals.total") && (
          <small>{t.calculated}</small>
        )}
        {!locked && <p>{t.note}</p>}
        {!locked && (
          <button
            className="primary"
            disabled={busy || name === (d.buyer.name ?? "")}
          >
            {busy ? t.wait : t.save}
          </button>
        )}
      </form>
      </div>
      </div>
    </>
  )
}
