"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { Queue, type DailySale } from "@/lib/batch"
import { DraftRecord } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { api, useResource } from "../client"
import { LoadState, useShell } from "../shell"
import { DailySalesPanels, salesCalendarDate } from "./daily-sales"

export default function Consolidation() {
  const { bm, epoch } = useShell()
  const t = (en: string, ms: string) => bm ? ms : en
  const router = useRouter()
  const queue = useResource("consolidation", Queue, epoch)
  const [updated, setUpdated] = useState<Record<string, DailySale>>({})
  const [panel, showPanel] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")
  const flight = useRef(false)
  const today = queue.data?.today
  const month = today?.slice(0, 7)
  const saved = queue.data?.days ?? []
  const rows = new Map(saved.map((sale) => [sale.date, sale]))
  for (const sale of Object.values(updated)) {
    const prior = rows.get(sale.date)
    if (sale.date.slice(0, 7) === month && (!prior || prior.revision < sale.revision))
      rows.set(sale.date, sale)
  }
  const days = [...rows.values()].sort((a, b) => b.date.localeCompare(a.date))
  const finalized = days.some((sale) => sale.batchId)
  const monthlyTotal = days.reduce((total, sale) => total + sale.total, 0)
  const dateFormat = new Intl.DateTimeFormat(bm ? "ms-MY" : "en-MY", {
    dateStyle: "medium",
    timeZone: "Asia/Kuala_Lumpur",
  })
  const monthFormat = new Intl.DateTimeFormat(bm ? "ms-MY" : "en-MY", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kuala_Lumpur",
  })

  function reload() {
    setUpdated({})
    queue.retry()
  }

  async function send() {
    if (flight.current || !days.length || finalized) return
    flight.current = true
    wait(true)
    fail("")
    try {
      const result = await api("consolidation", DraftRecord, "POST", {
        days: days.map(({ date, revision }) => ({ date, revision })),
      })
      router.push("/review/" + result.id)
    } catch (e) {
      fail(e instanceof Error ? e.message : "ERROR")
      reload()
      flight.current = false
      wait(false)
    }
  }

  return (
    <section className="batch-queue">
      <div className="queue-title">
        <h1>{t("Consolidation Queue", "Senarai Penyatuan")}</h1>
        <p>{t("Monthly sales for General Public", "Jualan bulanan untuk orang awam")}</p>
      </div>
      <div className="queue-controls">
        <strong>{today ? monthFormat.format(salesCalendarDate(today)) : t("Current month", "Bulan semasa")}</strong>
        <button type="button" className="secondary" disabled={!today || busy} onClick={() => showPanel(true)}>
          {finalized ? t("View daily sales", "Lihat jualan harian") : t("+ Add daily sales", "+ Tambah jualan harian")}
        </button>
      </div>
      {error && <p className="notice" role="alert">
        {error === "BATCH_CHANGED" ? t("Monthly sales changed. Review the updated total before submitting.", "Jualan bulanan telah berubah. Semak jumlah terkini sebelum menghantar.")
          : error === "SALES_LOCKED" ? t("A consolidated invoice already exists for this month.", "Invois penyatuan sudah wujud untuk bulan ini.")
          : error === "BATCH_LIMIT" ? t("This month exceeds the simulator item limit.", "Jualan bulan ini melebihi had item simulator.")
          : error === "BATCH_TAX" ? t("Daily-sales batches use the non-SST demo profile.", "Kelompok jualan harian menggunakan profil demo tanpa SST.")
          : t("Could not confirm submission. Check the invoice ledger before trying again.", "Penghantaran tidak dapat disahkan. Semak senarai invois sebelum mencuba lagi.")}
      </p>}
      {!queue.data ? <LoadState {...queue} /> : (
        <section className="card queue-list" aria-label={t("Current month sales", "Jualan bulan semasa")}>
          <div className="queue-row queue-label"><span>{t("Date", "Tarikh")}</span><span>{t("Total sales", "Jumlah jualan")}</span></div>
          {!days.length && <p className="queue-empty" role="status">
            {t("No daily sales this month. Add a date and enter its items to get started.", "Tiada jualan harian bulan ini. Tambah tarikh dan masukkan item untuk bermula.")}
          </p>}
          {days.map((sale) => {
            const label = dateFormat.format(salesCalendarDate(sale.date))
            return <div key={sale.date} className="queue-row queue-day">
              <div>
                <strong>{label}</strong>
                {sale.batchId && (
                  <Link className="queue-batch-link" href={"/review/" + sale.batchId}>
                    {t("View batch", "Lihat kelompok")}
                  </Link>
                )}
              </div>
              <strong>{formatRM(sale.total)}</strong>
            </div>
          })}
          <div className="queue-row queue-total"><strong>{t("Total monthly sales", "Jumlah jualan bulanan")}</strong><strong>{formatRM(monthlyTotal)}</strong></div>
        </section>
      )}
      <footer className="queue-submit">
        {finalized ? (
          <p>{t("A consolidated invoice was submitted for this month.", "Invois penyatuan telah dihantar untuk bulan ini.")}</p>
        ) : (
          <>
            <p>{t("Submitting includes all saved sales and closes sales entry for this month.", "Penghantaran merangkumi semua jualan tersimpan dan menutup catatan jualan untuk bulan ini.")}</p>
            <button className="primary" type="button" disabled={!days.length || busy} onClick={send}>
              {busy ? t("Submitting…", "Menghantar…") : t("Submit monthly invoice", "Hantar invois bulanan")}
            </button>
          </>
        )}
      </footer>
      {panel && today && <DailySalesPanels today={today} days={days} formatDate={dateFormat} readOnly={finalized} onClose={() => showPanel(false)}
        onSaved={(sale) => setUpdated((old) => ({ ...old, [sale.date]: sale }))}
        onReload={() => { showPanel(false); reload() }}
      />}
    </section>
  )
}
