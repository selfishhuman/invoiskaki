"use client"
import Link from "next/link"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { z } from "zod"
import { DraftRecord, RequestHistory, Summary } from "@/lib/schemas"
import { PdfPreview } from "./pdf-preview"
import { formatRM } from "@/lib/money"
import { counts, searchLedger } from "@/lib/ledger"
import { useResource } from "./client"
import { useShell, LoadState } from "./shell"
const list = z.array(Summary)
export function HomeCounts() {
  const { bm, epoch, setQuery, setFilter, setSelectedInvoiceId, scroll, ledgerListScroll } = useShell()
  const rows = useResource("drafts", list, epoch)
  const history = useResource("requests", RequestHistory, epoch)
  const pending = history.data?.filter(request => request.state === "pending")
  const c = rows.data && counts(rows.data)
  const draftCount = rows.data && searchLedger(rows.data, "", "draft").length
  function openLedger(filter: "action" | "draft") {
    setFilter(filter)
    setQuery("")
    setSelectedInvoiceId("")
    scroll.current = 0
    ledgerListScroll.current = 0
  }
  return (
    <section className="home-actions" aria-labelledby="home-heading">
      <h1 id="home-heading">{bm ? "Ringkasan invois" : "Invoice overview"}</h1>
      {c && <small>{bm ? "Dicipta hari ini" : "Created today"} · {c.today}</small>}
      <div className="home-tiles">
        <Link href="/invoices" onClick={() => openLedger("action")}>
          <strong>{c?.action ?? "—"}</strong>{bm ? "Perlu tindakan" : "Needs action"} ↗
        </Link>
        <Link href="/invoices" onClick={() => openLedger("draft")}>
          <strong>{draftCount ?? "—"}</strong>{bm ? "Lihat & edit draf" : "View & Edit Drafts"} ↗
        </Link>
      </div>
      {!rows.data && <LoadState {...rows}/>}
      <details className="pending-orders">
        <summary>{bm ? "Permintaan pembeli menunggu" : "Pending buyer requests"} · {pending?.length ?? "—"}</summary>
        {!pending ? <LoadState {...history}/> : pending.length === 0
          ? <p>{bm ? "Tiada permintaan menunggu." : "No pending buyer requests."}</p>
          : pending.map(request => <Link key={request.requestId} href={"/review/" + request.draftId}>
            {request.invoiceNo} · {request.fields.map(field => field === "buyer.tin" ? "TIN" : "BRN").join(" + ")} →
          </Link>)}
      </details>
      <a className="primary home-capture" href="#capture-order">{bm ? "＋ Rakam pesanan baharu" : "＋ Capture a new order"}</a>
    </section>
  )
}
const reasons = {
  MISSING_BUYER_TIN: ["Missing buyer TIN", "TIN pembeli tiada"],
  MISSING_BUYER_BRN: [
    "Missing registration number",
    "Nombor pendaftaran tiada",
  ],
  INVALID_TIN_FORMAT: ["Check TIN format", "Semak format TIN"],
  OVER_10K_INDIVIDUAL: [
    "Buyer identification needed",
    "Pengenalan pembeli diperlukan",
  ],
  INDIVIDUAL_ONLY_ACTIVITY: [
    "Check buyer identification",
    "Semak pengenalan pembeli",
  ],
  TOTAL_MISMATCH: ["Check the stated total", "Semak jumlah tercatat"],
  ISSUANCE_WINDOW_EXCEEDED: ["Check the issue date", "Semak tarikh invois"],
  MISSING_REQUIRED_FIELD: [
    "Complete required details",
    "Lengkapkan butiran diperlukan",
  ],
  LOW_CONFIDENCE: ["Confirm a captured value", "Sahkan nilai yang dibaca"],
  USE_GENERAL_TIN: ["Confirm the general TIN", "Sahkan TIN am"],
  CONSOLIDATION_ALLOWED: [
    "Eligible for consolidation",
    "Layak untuk penyatuan",
  ],
  TAX_TYPE_MISMATCH: ["Check the tax type", "Semak jenis cukai"],
  INVALID_CODE: ["Check the reference code", "Semak kod rujukan"],
}
function InvoiceSummary({ id, onOpen }: { id: string; onOpen: () => void }) {
  const { bm } = useShell()
  const r = useResource("drafts/" + encodeURIComponent(id), DraftRecord)
  const [items, showItems] = useState(false)
  const [lineIndex, setLineIndex] = useState(0)
  if (!r.data) return <LoadState {...r}/>
  const record = r.data, { buyer, totals, lines } = record.draft
  const money = (n?: number) => n === undefined ? "—" : formatRM(n)
  return <article className="invoice-summary">
    <div className="selected-heading"><small>{record.invoiceNo} · {new Intl.DateTimeFormat(bm ? "ms-MY" : "en-MY", {dateStyle:"medium",timeZone:"Asia/Kuala_Lumpur"}).format(new Date(record.updatedAt))}</small>
      <h2>{buyer.name || (bm ? "Pembeli tanpa nama" : "Unnamed buyer")}</h2>
      <span>{bm ? "Jumlah perlu dibayar" : "Total payable"}</span><strong className="big-total">{money(totals.total)}</strong>
    </div>
    <div className="summary-switch" role="group" aria-label={bm ? "Paparan invois" : "Invoice view"}>
      <button aria-pressed={!items} onClick={() => showItems(false)}>{bm ? "Butiran" : "Details"}</button>
      <button aria-pressed={items} onClick={() => showItems(true)}>{bm ? "Item pesanan" : "Line items"} · {lines.length}</button>
    </div>
    {!items ? <dl className="selected-fields">
      <div><dt>TIN</dt><dd>{buyer.tin || "—"}</dd></div><div><dt>BRN</dt><dd>{buyer.brn || "—"}</dd></div>
      <div><dt>{bm ? "Subjumlah" : "Subtotal"}</dt><dd>{money(totals.subtotal)}</dd></div><div><dt>{bm ? "Cukai" : "Tax"}</dt><dd>{money(totals.tax)}</dd></div>
    </dl> : <div className="selected-item">
      {lines[lineIndex] && <><strong>{lines[lineIndex].description}</strong><small>{lines[lineIndex].qty ?? "—"} × {money(lines[lineIndex].unitPrice)}</small></>}
      {lines.length > 1 && <div className="item-pages"><button aria-label={bm ? "Item sebelumnya" : "Previous item"} disabled={!lineIndex} onClick={()=>setLineIndex(lineIndex-1)}>←</button><span>{lineIndex+1} / {lines.length}</span><button aria-label={bm ? "Item seterusnya" : "Next item"} disabled={lineIndex+1===lines.length} onClick={()=>setLineIndex(lineIndex+1)}>→</button></div>}
    </div>}
    <div className="selected-actions"><PdfPreview id={id} bm={bm} valid={record.status === "valid"} disabled={false}/>
    <Link
      href={"/review/" + id}
      className="primary review-link"
      onNavigate={onOpen}
    >{bm ? "Buka invois" : "Open invoice"} →</Link></div>
  </article>
}
export function Ledger() {
  const { lang, bm, query, setQuery, filter, setFilter, epoch, scroll, ledgerListScroll, selectedInvoiceId, setSelectedInvoiceId } =
    useShell()
  const r = useResource("drafts", list, epoch)
  const [desktop, setDesktop] = useState(false)
  const restored = useRef(false)
  const listPane = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // The loading state and the single-column layout have different heights.
    if (!r.data || restored.current || desktop !== matchMedia("(min-width: 900px)").matches) return
    restored.current = true
    if (desktop && listPane.current) listPane.current.scrollTop = ledgerListScroll.current
    window.scrollTo({ top: scroll.current, behavior: "instant" })
  }, [r.data, desktop, scroll, ledgerListScroll])
  useEffect(() => {
    const mq = matchMedia("(min-width: 900px)")
    const update = () => setDesktop(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])
  const rows = r.data && searchLedger(r.data, query, filter)
  const current = rows?.find(row => row.id === selectedInvoiceId) ?? rows?.[0]
  return (
    <>
      <div className="eyebrow">{bm ? "RUANG PENJUAL" : "SELLER WORKSPACE"}</div>
      <h1>{bm ? "Invois" : "Invoices"}</h1>
      <p>
        {bm
          ? "Cari pesanan tersimpan dan sambung semakan."
          : "Find a saved order and pick up your review."}
      </p>
      <div className={desktop ? "ledger-workspace split" : "ledger-workspace"}>
      <section className="card ledger">
        <label>
          {bm ? "Cari invois" : "Search invoices"}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              bm
                ? "Pembeli, nombor invois atau jumlah RM"
                : "Buyer, invoice number or RM amount"
            }
          />
        </label>
        <div
          className="capture-tabs"
          role="group"
          aria-label={bm ? "Penapis" : "Filters"}
        >
          {(
            [
              ["all", "All", "Semua"],
              ["action", "Needs action", "Perlu tindakan"],
              ["draft", "Drafts", "Draf"],
              ["valid", "Valid", "Sah"],
              ["consolidated", "Consolidated", "Disatukan"],
            ] as const
          ).map(([v, en, ms]) => (
            <button
              key={v}
              aria-pressed={filter === v}
              onClick={() => setFilter(v)}
            >
              {bm ? ms : en}
            </button>
          ))}
        </div>
        {!rows ? (
          <LoadState {...r} />
        ) : (
          <>
            <small role="status">
              {rows.length}{" "}
              {bm ? "invois" : rows.length === 1 ? "invoice" : "invoices"}
            </small>
            <div ref={listPane} className="ledger-results" role="region" aria-label={bm ? "Senarai invois" : "Invoice list"} tabIndex={desktop ? 0 : undefined}>
            {rows.length === 0 && (
              <p className="empty">
                {!r.data?.length
                  ? bm
                    ? "Belum ada invois. Cipta draf di Utama."
                    : "No invoices yet. Create a draft on Home."
                  : bm
                    ? "Tiada padanan. Cuba carian atau penapis lain."
                    : "No matches. Try another search or filter."}
              </p>
            )}
            {rows.map((row) => {
              const state =
                row.status === "draft" && row.needsAction
                  ? "action"
                  : row.status
              const labels = {
                draft: ["Draft", "Draf"],
                action: ["Needs action", "Perlu tindakan"],
                valid: ["Mock valid", "Sah (demo)"],
                invalid: ["Mock rejected", "Ditolak (demo)"],
                submitted: ["Submitted (demo)", "Dihantar (demo)"],
                cancelled: ["Cancelled", "Dibatalkan"],
              }
              const type = {
                business: ["Business", "Perniagaan"],
                individual: ["Individual buyer", "Pembeli individu"],
                unknown: [
                  "Buyer type unknown",
                  "Jenis pembeli tidak diketahui",
                ],
              }[row.buyerType]
              const route = {
                individual: ["Individual invoice", "Invois individu"],
                consolidation: ["Consolidation", "Penyatuan"],
                undecided: ["Route undecided", "Laluan belum ditentukan"],
              }[row.route]
              const i = bm ? 1 : 0
              return (
                <Link
                  className="invoice-row"
                  key={row.id}
                  href={"/review/" + row.id}
                  aria-current={desktop && current?.id === row.id ? "true" : undefined}
                  onClick={(event) => {
                    if (desktop && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                      event.preventDefault()
                      setSelectedInvoiceId(row.id)
                    }
                  }}
                  onNavigate={() => {
                    setSelectedInvoiceId(row.id)
                    scroll.current = window.scrollY
                  }}
                >
                  <div className="row-head">
                    <strong>
                      {row.isBatch ? (bm?"Invois penyatuan":"Consolidated invoice") : row.buyerName ||
                        (bm ? "Pembeli tanpa nama" : "Unnamed buyer")}
                    </strong>
                    <b>{row.total === undefined ? "—" : formatRM(row.total)}</b>
                  </div>
                  <small>
                    {row.invoiceNo} ·{" "}
                    {new Intl.DateTimeFormat(
                      lang === "ms" ? "ms-MY" : "en-MY",
                      {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "Asia/Kuala_Lumpur",
                      },
                    ).format(new Date(row.updatedAt))}
                  </small>
                  <small>
                    {type[i]} · {route[i]}
                  </small>
                  <span className={"pill " + state}>{row.batchId ? (bm?"Termasuk dalam kelompok":"Included in batch") : labels[state][i]}</span>{" "}
                  <span>
                    {row.reason
                      ? reasons[row.reason][i]
                      : (row.mockRef ??
                        (row.route === "consolidation" && !row.batchId && !row.isBatch
                          ? reasons.CONSOLIDATION_ALLOWED[i]
                          : ""))}
                  </span>
                </Link>
              )
            })}
            </div>
          </>
        )}
      </section>
      {desktop && <section className="ledger-detail" aria-label={bm ? "Invois terpilih" : "Selected invoice"} key={current?.id ?? "empty"}>
        {current ? <InvoiceSummary id={current.id} onOpen={() => {
          setSelectedInvoiceId(current.id)
          ledgerListScroll.current = listPane.current?.scrollTop ?? 0
          scroll.current = window.scrollY
        }}/> : rows && <p>{bm ? "Pilih invois daripada senarai untuk melihat butirannya." : "Select an invoice from the list to see its details."}</p>}
      </section>}
      </div>
    </>
  )
}
