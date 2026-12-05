"use client"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { DraftRecord, SubmissionStatus } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { api, useResource } from "./client"
import { LanguagePicker, LoadState, useShell } from "./shell"
import { DraftCheck } from "./draft-check"
import { copy } from "./copy"
import { PdfPreview } from "./pdf-preview"
import { AttemptTrail, reasonHint } from "./rejected-attempts"
const amount = (v?: number) => (v === undefined ? "—" : formatRM(v))
export function Review({ id }: { id: string }) {
  const r = useResource("drafts/" + encodeURIComponent(id), DraftRecord)
  const { bm } = useShell()
  return (
    <section className="detail">
      {!r.data ? <><ReviewBack bm={bm} /><LoadState {...r} /></> : r.data.batchId ? (
        <section className="card">
          <ReviewBack bm={bm} />
          <h1>{r.data.invoiceNo}</h1>
          <p>{bm ? "Pesanan ini termasuk dalam invois penyatuan." : "This order is included in a consolidated invoice."}</p>
          <Link href={"/review/" + r.data.batchId}>{bm ? "Lihat kelompok" : "View batch"} →</Link>
        </section>
      ) : <Editor key={id} initial={r.data} />}
    </section>
  )
}

function ReviewBack({ bm }: { bm: boolean }) {
  return (
    <Link href="/invoices" className="back review-back" scroll={false}>
      <span aria-hidden="true">←</span>
      <span className="sr-only">{bm ? "Semua invois" : "All invoices"}</span>
    </Link>
  )
}

function Editor({ initial }: { initial: DraftRecord }) {
  const { lang, bm } = useShell(),
    t = copy[lang]
  const [record, setRecord] = useState(initial),
    [busy, load] = useState(false),
    [message, notify] = useState<"savedOk">()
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
    if (locked || busy || reviewing || sending.current) return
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
      if (busy || reviewing || next.revision <= record.revision) return
      setRecord(next)
    },
    [busy, record, reviewing],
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
      notify(undefined)
    } catch {
      setSubmitError("REOPEN")
    } finally {
      sending.current = false
      load(false)
    }
  }
  const buyer = d.buyer
  const address = buyer.address
  const details = (
    <div className="review-summary">
      <section className="card buyer-profile">
        <div className="field-caption">{bm ? "Profil pembeli" : "Buyer profile"}</div>
        <h2>{buyer.name || t.unknown}</h2>
        <p>{buyer.type === "business" ? (bm ? "Perniagaan" : "Business") : buyer.type === "individual" ? (bm ? "Individu" : "Individual") : (bm ? "Jenis pembeli belum dikenal pasti" : "Unknown buyer type")}</p>
        <dl>
          {(buyer.type === "business" || buyer.brn) && <div><dt>BRN</dt><dd>{buyer.brn || <span className="missing-value">{bm ? "Tiada" : "Missing"}</span>}</dd></div>}
          {(buyer.type === "business" || buyer.tin) && <div><dt>TIN</dt><dd>{buyer.tin || <span className="missing-value">{bm ? "Tiada" : "Missing"}</span>}</dd></div>}
          {buyer.idNo && <div><dt>{bm ? "ID pembeli" : "Buyer ID"}</dt><dd>{buyer.idNo}</dd></div>}
        </dl>
        {(buyer.email || buyer.phone) && <p className="buyer-contact">{[buyer.email, buyer.phone].filter(Boolean).join(" · ")}</p>}
        {address && <p className="buyer-contact">{[address.line1, address.line2, [address.postcode, address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</p>}
      </section>
      <section className="card review-payable">
        <div className="payable-total"><strong>{t.total}</strong><strong>{amount(d.totals.total)}</strong></div>
        {record.derivedFields.includes("totals.total") && <small>{t.calculated}</small>}
        <details>
          <summary>{bm ? "Lihat item dan sumber asal" : "View line items & original source"}</summary>
          {d.lines.map((line, i) => (
            <div className="row" key={i}><span>{line.description}</span><span>{line.qty ?? "—"} × {amount(line.unitPrice)}</span></div>
          ))}
          <div className="row"><span>{bm ? "Cukai" : "Tax"}</span><span>{amount(d.totals.tax)}</span></div>
          {record.capture?.receipt04 && (
            <img className="review-source" src={"/api/drafts/" + record.id + "/receipt"} alt={bm ? "Resit tulisan tangan asal" : "Original handwritten receipt"} loading="lazy" />
          )}
        </details>
      </section>
    </div>
  )
  return (
    <>
      <div className="review-heading">
        <ReviewBack bm={bm} />
        <h1>{record.invoiceNo}</h1>
        <PdfPreview
          id={record.id}
          bm={bm}
          valid={record.status === "valid"}
          disabled={busy || reviewing}
          compact
        />
      </div>
      <div className="review-language"><LanguagePicker /></div>
      {record.batch && (
        <section className="card consolidated-review">
          <h2>{bm ? "Invois penyatuan" : "Consolidated invoice"}</h2>
          <p>{record.batch.month} · {amount(d.totals.total)}</p>
          {"days" in record.batch ? (
            <details>
              <summary>{bm ? "Tarikh jualan bulanan" : "Monthly sales dates"}</summary>
              {record.batch.days.map((sale) => (
                <p key={sale.date}>
                  {new Intl.DateTimeFormat(bm ? "ms-MY" : "en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(sale.date + "T12:00:00+08:00"))}
                  {" · "}{amount(sale.total)}
                </p>
              ))}
            </details>
          ) : (
            <details>
              <summary>{bm ? "Pesanan terpilih" : "Selected orders"}</summary>
              {record.batch.orders.map((member) => (
                <p key={member.id}>
                  <Link href={"/review/" + member.id}>{member.invoiceNo}</Link> · {amount(member.total)}
                </p>
              ))}
            </details>
          )}

          <Link className="back" href="/consolidation">{bm ? "Senarai penyatuan" : "Consolidation queue"} →</Link>
        </section>
      )}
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
      {record.retryOf !== undefined && <AttemptTrail record={record} />}
      {locked && details}
      {message && <p className="notice" role="status">{t[message]}</p>}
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
          canSubmit={!busy && !reviewing}
          onReviewBusy={setReviewing}
          onReviewed={(next) => {
            setRecord(next)
            notify("savedOk")
            setSubmitError("")
          }}
        >
          {details}
        </DraftCheck>
      )}
    </>
  )
}
