"use client"
import Link from "next/link"
import { useEffect } from "react"
import { z } from "zod"
import { RequestHistory, Summary } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { counts, searchLedger, type Filter } from "@/lib/ledger"
import { useResource } from "./client"
import { useShell, LoadState } from "./shell"
const list = z.array(Summary)
export function HomeCounts({ onCapture }: { onCapture: (trigger: HTMLButtonElement) => void }) {
  const { bm, epoch, setQuery, setFilter, scroll } = useShell()
  const rows = useResource("drafts", list, epoch)
  const history = useResource("requests", RequestHistory, epoch)
  const c = rows.data && counts(rows.data)
  const pending = history.data?.filter((request) => request.state === "pending").length
  const draftCount = rows.data?.filter((row) => row.status === "draft" && !row.batchId).length
  const validTotal = rows.data?.reduce((total, row) => row.status === "valid" ? total + (row.total ?? 0) : total, 0)
  function openLedger(filter: Filter) {
    setFilter(filter)
    setQuery("")
    scroll.current = 0
  }
  return (
    <section className="home-dashboard" aria-label={bm ? "Ringkasan invois" : "Invoice overview"}>
      <h1 className="sr-only">{bm ? "Utama" : "Home"}</h1>
      <div className="home-metrics">
        <Link href="/invoices" onClick={() => openLedger("valid")}>
          <strong>{validTotal === undefined ? "—" : formatRM(validTotal)}</strong>
          <span>{bm ? "Sah dalam simulasi" : "Mock valid"}</span>
          {c && <span>{bm ? "Dicipta hari ini" : "Created today"} · {c.today}</span>}
        </Link>
        <Link href="/invoices" onClick={() => openLedger("action")}>
          <strong>{c?.action ?? "—"}</strong>
          <span>{bm ? "Perlu tindakan" : "Needs action"}</span>
        </Link>
      </div>
      {!rows.data && <LoadState {...rows} />}
      <div className="home-shortcuts">
        <button type="button" className="primary" aria-haspopup="dialog" onClick={(event) => onCapture(event.currentTarget)}>
          {bm ? "+ Invois baharu daripada mesej atau resit" : "+ New invoice from chat or receipt"}
        </button>
        <Link className="secondary" href="/invoices" onClick={() => openLedger("draft")}>
          {bm ? "Lihat dan edit draf" : "View & edit drafts"}{draftCount === undefined ? "" : " · " + draftCount}
        </Link>
      </div>
      <section className="home-status">
        <h2>{bm ? "Status semakan LHDN" : "LHDN checks and workflows"}</h2>
        <Link className="workflow red" href="/menu#buyer-requests">
          <span><strong>{bm ? "Pautan TIN pembeli" : "Buyer TIN request links"}</strong><small>{pending === undefined ? "—" : bm ? pending + " menunggu" : pending + " pending"}</small></span>
          <span aria-hidden="true">›</span>
        </Link>
        <Link className="workflow amber" href="/consolidation">
          <span><strong>{bm ? "Penyatuan bulanan" : "Monthly consolidation"}</strong><small>{bm ? "Lihat jualan yang layak" : "View eligible sales"}</small></span>
          <span aria-hidden="true">›</span>
        </Link>
        <Link className="workflow green" href="/rules">
          <span><strong>{bm ? "Panduan LHDN" : "LHDN rules"}</strong><small>{bm ? "Semakan invois demo" : "Demo invoice checks"}</small></span>
          <span aria-hidden="true">›</span>
        </Link>
      </section>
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
export function Ledger() {
  const { lang, bm, query, setQuery, filter, setFilter, epoch, scroll } =
    useShell()
  const r = useResource("drafts", list, epoch)
  useEffect(() => {
    if (r.data) {
      window.scrollTo(0, scroll.current)
    }
  }, [r.data, scroll])
  const rows = r.data && searchLedger(r.data, query, filter)
  return (
    <>
      <section className="card ledger">
        <label>
          <span className="sr-only">{bm ? "Cari invois" : "Search invoices"}</span>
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
        <h1>{bm ? "Invois" : "Invoices"}</h1>
        {!rows ? (
          <LoadState {...r} />
        ) : (
          <>
            <small role="status">
              {rows.length}{" "}
              {bm ? "invois" : rows.length === 1 ? "invoice" : "invoices"}
            </small>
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
                  className={"invoice-row " + (row.isBatch ? "batch" : state)}
                  key={row.id}
                  href={"/review/" + row.id}
                  onClick={() => {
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
                  <span className="ledger-reason">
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
          </>
        )}
      </section>
    </>
  )
}
