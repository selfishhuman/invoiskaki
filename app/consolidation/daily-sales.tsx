"use client"

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { DailyItem, DailySale, dailyTotal } from "@/lib/batch"
import { formatRM, toSen } from "@/lib/money"
import { api } from "../client"
import { useShell } from "../shell"

export const salesCalendarDate = (day: string) => new Date(day + "T12:00:00+08:00")

function SalesPanel({ id, children, onClose, busy = false }: {
  id: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return <dialog ref={dialog} className="sales-dialog" aria-labelledby={id} onCancel={(event) => {
    event.preventDefault()
    if (!busy) onClose()
  }}>{children}</dialog>
}

export function DailySalesPanels({ today, days, formatDate, readOnly, onClose, onSaved, onReload }: {
  today: string
  days: DailySale[]
  readOnly: boolean
  formatDate: Intl.DateTimeFormat
  onClose: () => void
  onSaved: (sale: DailySale) => void
  onReload: () => void
}) {
  const { bm } = useShell()
  const t = (en: string, ms: string) => bm ? ms : en
  const [newDate, setNewDate] = useState(today)
  const [editing, edit] = useState<string>()
  return <>
    <SalesPanel id="sales-dates-heading" onClose={onClose}>
      <header className="sales-panel-header">
        <h2 id="sales-dates-heading">{t("Daily sales", "Jualan harian")}</h2>
        <button type="button" className="secondary" onClick={onClose}>{t("Close", "Tutup")}</button>
      </header>
      <div className="sales-panel-body">
        <p>{readOnly ? t("A consolidated invoice was submitted for this month.", "Invois penyatuan telah dihantar untuk bulan ini.") : t("Enter sales eligible for consolidation here.", "Masukkan jualan yang layak untuk penyatuan di sini.")}</p>
        <div className="card queue-list">
          <div className="queue-row queue-label"><span>{t("Date", "Tarikh")}</span><span>{t("Total sales", "Jumlah jualan")}</span></div>
          {days.length === 0 && <p className="queue-empty">{t("No sales dates saved yet.", "Belum ada tarikh jualan yang disimpan.")}</p>}
          {days.map((sale) => (
            <button type="button" className="queue-row sales-date-button" key={sale.date} onClick={() => edit(sale.date)}>
              <span>{formatDate.format(salesCalendarDate(sale.date))}{sale.batchId && <small>{t("Included in a batch", "Termasuk dalam kelompok")}</small>}</span>
              <strong>{formatRM(sale.total)}</strong>
            </button>
          ))}
        </div>
        {!readOnly && <form className="sales-date-form" onSubmit={(event) => { event.preventDefault(); edit(newDate) }}>
          <label>{t("Sales date", "Tarikh jualan")}
            <input type="date" required min={today.slice(0, 7) + "-01"} max={today} value={newDate}
              onChange={(event) => setNewDate(event.target.value)} />
          </label>
          <button type="submit" className="primary">{t("Add date", "Tambah tarikh")}</button>
        </form>}
      </div>
    </SalesPanel>
    {editing && <DayEditor date={editing} sale={days.find((day) => day.date === editing)} formatDate={formatDate} readOnly={readOnly}
      onClose={() => edit(undefined)}
      onSaved={(sale) => { onSaved(sale); edit(undefined) }}
      onReload={onReload}
    />}
  </>
}

function asInputs(item: DailyItem) {
  return { name: item.name, quantity: String(item.quantity), price: formatRM(item.unitPrice).slice(2).replaceAll(",", "") }
}

function parseItems(lines: ReturnType<typeof asInputs>[]) {
  try {
    return lines.map(({ name, quantity, price }) => DailyItem.parse({
      name,
      quantity: /^(?:\d+\.?\d*|\.\d+)$/.test(quantity.trim()) ? Number(quantity) : NaN,
      unitPrice: toSen(price),
    }))
  } catch {
    return null
  }
}

function DayEditor({ date, sale, formatDate, readOnly, onClose, onSaved, onReload }: {
  date: string
  sale?: DailySale
  readOnly: boolean
  formatDate: Intl.DateTimeFormat
  onClose: () => void
  onSaved: (sale: DailySale) => void
  onReload: () => void
}) {
  const { bm } = useShell()
  const t = (en: string, ms: string) => bm ? ms : en
  const [lines, setLines] = useState(() => sale?.items.map(asInputs) ?? [])
  const [error, setError] = useState("")
  const [busy, wait] = useState(false)
  const flight = useRef(false)
  const locked = readOnly || Boolean(sale?.batchId)
  const items = parseItems(lines)
  let total: number | undefined
  try {
    total = items ? dailyTotal(items) : undefined
  } catch {
    total = undefined
  }

  function update(index: number, field: keyof ReturnType<typeof asInputs>, value: string) {
    setLines((old) => old.map((line, at) => at === index ? { ...line, [field]: value } : line))
    setError("")
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || flight.current) return
    if (!items?.length || total === undefined) {
      setError("ITEMS")
      return
    }
    flight.current = true
    wait(true)
    setError("")
    try {
      const result = await api("consolidation", DailySale, "PUT", { date, revision: sale?.revision ?? 0, items })
      onSaved(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : "ERROR")
      flight.current = false
      wait(false)
    }
  }

  const stale = error === "SALES_CHANGED" || error === "SALES_LOCKED" || error === "SALES_DATE"
  return <SalesPanel id="sales-items-heading" busy={busy} onClose={onClose}>
    <header className="sales-panel-header">
      <div>
        <h2 id="sales-items-heading">{t("Sales items", "Item jualan")}</h2>
        <p>{formatDate.format(salesCalendarDate(date))}</p>
      </div>
      <button type="button" className="secondary" disabled={busy} onClick={onClose}>{t("Back", "Kembali")}</button>
    </header>
    <form className="sales-panel-body" onSubmit={save}>
      {locked && <p>{t("Sales entry for this month is closed.", "Catatan jualan untuk bulan ini telah ditutup.")}</p>}
      {!lines.length && <p>{t("Add an item to record sales for this date.", "Tambah item untuk merekod jualan pada tarikh ini.")}</p>}
      {lines.map((line, index) => (
        <fieldset className="sales-item" key={index} disabled={busy || locked}>
          <legend>{t("Item", "Item")} {index + 1}</legend>
          <label>{t("Item name", "Nama item")}
            <input type="text" required maxLength={500} value={line.name}
              onChange={(event) => update(index, "name", event.target.value)} />
          </label>
          <label>{t("Quantity", "Kuantiti")}
            <input type="text" inputMode="decimal" required value={line.quantity}
              onChange={(event) => update(index, "quantity", event.target.value)} />
          </label>
          <label>{t("Unit price (RM)", "Harga seunit (RM)")}
            <input type="text" inputMode="decimal" required value={line.price}
              onChange={(event) => update(index, "price", event.target.value)} />
          </label>
          {!locked && <button type="button" className="secondary" onClick={() => {
            setLines((old) => old.filter((_, at) => at !== index))
            setError("")
          }}>{t("Remove item", "Buang item")}</button>}
        </fieldset>
      ))}
      {!locked && <button type="button" className="secondary" disabled={busy || lines.length === 1000}
        onClick={() => setLines((old) => [...old, { name: "", quantity: "", price: "" }])}>
        {t("+ Add item", "+ Tambah item")}
      </button>}
      <div className="queue-row queue-total sales-day-total">
        <strong>{t("Total sales", "Jumlah jualan")}</strong><strong aria-live="polite">{total === undefined ? "—" : formatRM(total)}</strong>
      </div>
      {error && <p className="notice" role="alert">
        {stale ? t("This date changed or is outside the current month. Reload the queue.", "Tarikh ini berubah atau di luar bulan semasa. Muat semula senarai.")
          : error === "ITEMS" ? t("Enter a name, positive quantity and a price with up to two decimal places for every item.", "Masukkan nama, kuantiti positif dan harga hingga dua tempat perpuluhan bagi setiap item.")
          : error === "SALES_AMOUNT" ? t("The sales amount is too large.", "Jumlah jualan terlalu besar.")
          : t("Could not save the items. Try again.", "Gagal menyimpan item. Cuba lagi.")}
      </p>}
      {!locked && (stale ? <button type="button" className="primary" onClick={onReload}>{t("Reload queue", "Muat semula senarai")}</button>
        : <button type="submit" className="primary" disabled={busy || !lines.length}>{busy ? t("Saving…", "Menyimpan…") : t("Save day", "Simpan jualan harian")}</button>)}
    </form>
  </SalesPanel>
}
