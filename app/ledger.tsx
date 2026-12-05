"use client"
import Link from "next/link"
import { useEffect } from "react"
import { z } from "zod"
import { Summary } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { counts, searchLedger } from "@/lib/ledger"
import { useResource } from "./client"
import { useShell, LoadState } from "./shell"
const list = z.array(Summary)
export function HomeCounts() {
  const { bm, epoch, setQuery, setFilter, scroll } = useShell()
  const rows = useResource("drafts", list, epoch)
  if (!rows.data) return <LoadState {...rows} />
  const c = counts(rows.data)
  return (
    <section className="stats">
      <div>
        <strong>{c.today}</strong>
        <span>{bm ? "Dicipta hari ini" : "Created today"}</span>
      </div>
      <Link
        href="/invoices"
        onClick={() => {
          setFilter("action")
          setQuery("")
          scroll.current = 0
        }}
      >
        <strong>{c.action} ↗</strong>
        <span>{bm ? "Perlu tindakan" : "Needs action"}</span>
      </Link>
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
      <div className="eyebrow">{bm ? "RUANG PENJUAL" : "SELLER WORKSPACE"}</div>
      <h1>{bm ? "Invois" : "Invoices"}</h1>
      <p>
        {bm
          ? "Cari pesanan tersimpan dan sambung semakan."
          : "Find a saved order and pick up your review."}
      </p>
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
          </>
        )}
      </section>
    </>
  )
}
