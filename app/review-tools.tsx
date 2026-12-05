"use client"
import { useEffect, useRef, useState } from "react"
import { ExplanationButton } from "./explanation-button"
import { api } from "./client"
import { OriginalReceipt } from "./original-receipt"
import { LineItemEditor } from "./line-item-editor"
import { useShell } from "./shell"
import { DraftRecord, Field, type Issue, type Validation } from "@/lib/schemas"
import { fixLabel } from "@/lib/explain"
import { formatRM, lineSen, toSen } from "@/lib/money"

type Mode = { kind: "fix" | "confirm" | "edit"; field: string; issue?: Issue }

function InvoiceFieldPicker({ title, field, fields, label, onSelect }: {
  title: string
  field: string
  fields: string[]
  label: (field: string) => string
  onSelect: (field: string) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function dismiss() {
    setOpen(false)
    trigger.current?.focus()
  }
  function choose(next: string) {
    if (next !== field) onSelect(next)
    dismiss()
  }
  return (
    <div className="invoice-field-picker" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <label htmlFor="invoice-field-trigger">{title}</label>
      <button type="button" id="invoice-field-trigger" ref={trigger}
        aria-label={title + " · " + label(field)} aria-expanded={open} aria-haspopup="listbox"
        aria-controls={open ? "invoice-field-list" : undefined}
        onClick={() => setOpen(!open)}>
        {label(field)}<span aria-hidden="true" className="field-chevron" />
      </button>
      {open && <select id="invoice-field-list" size={5} autoFocus aria-label={title}
        defaultValue={field}
        onClick={event => {
          if (event.target instanceof HTMLOptionElement) choose(event.target.value)
        }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault()
            dismiss()
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            choose(event.currentTarget.value)
          }
        }}>
        {fields.map(option => <option key={option} value={option}>{label(option)}</option>)}
      </select>}
    </div>
  )
}

function read(root: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (v, k) =>
        v && typeof v === "object" && Object.hasOwn(v, k)
          ? Reflect.get(v, k)
          : undefined,
      root,
    )
}
const isMoney = (f: string) =>
  f.startsWith("totals.") || /\.(unitPrice|discount)$/.test(f)
function inputValue(v: unknown, money: boolean) {
  return typeof v === "number" && money
    ? (BigInt(v) / 100n).toString() +
        "." +
        (BigInt(v) % 100n).toString().padStart(2, "0")
    : v === null || v === undefined
      ? ""
      : typeof v === "object"
        ? JSON.stringify(v)
        : String(v)
}
export function ReviewTools({
  record,
  result,
  lang,
  enabled,
  onBusy,
  onSaved,
}: {
  record: DraftRecord
  result: Validation
  lang: "en" | "ms"
  enabled: boolean
  onBusy: (v: boolean) => void
  onSaved: (r: DraftRecord) => void
}) {
  const t = (en: string, ms: string) => (lang === "ms" ? ms : en),
    d = record.draft
  const [mode, setMode] = useState<Mode>(),
    [value, setValue] = useState(""),
    [working, setWorking] = useState(false),
    [error, setError] = useState("")
  const dialog = useRef<HTMLDialogElement>(null),
    flight = useRef(false)
  const { seller } = useShell()
  useEffect(() => {
    if (!mode) return
    const el = dialog.current
    el?.showModal()
    el?.querySelector<HTMLElement>("[data-field-input]")?.focus()
    return () => el?.close()
  }, [!!mode])
  useEffect(() => () => onBusy(false), [onBusy])
  function start(m: Mode) {
    setValue(
      inputValue(
        read(
          { ...d, supplier: { ...seller.data, ...record.retrySupplier } },
          m.field,
        ),
        isMoney(m.field),
      ),
    )
    setError("")
    setMode(m)
    onBusy(true)
  }
  function close() {
    if (flight.current) return
    setMode(undefined)
    setError("")
    onBusy(false)
  }
  const labels: Record<string, string> = {
    "buyer.type": t("Buyer type", "Jenis pembeli"),
    "buyer.name": t("Buyer name", "Nama pembeli"),
    "buyer.tin": "TIN",
    "buyer.brn": "BRN",
    "buyer.idNo": t("Buyer ID", "ID pembeli"),
    "buyer.phone": t("Phone", "Telefon"),
    "buyer.email": t("Email", "E-mel"),
    "buyer.address": t("Buyer address", "Alamat pembeli"),
    "buyer.address.line1": t("Address line 1", "Baris alamat 1"),
    "buyer.address.line2": t("Address line 2", "Baris alamat 2"),
    "buyer.address.city": t("City", "Bandar"),
    "buyer.address.state": t("State code", "Kod negeri"),
    "buyer.address.country": t("Country code", "Kod negara"),
    "buyer.address.postcode": t("Postcode", "Poskod"),
    "totals.subtotal": t("Subtotal", "Subjumlah"),
    "totals.tax": t("Tax", "Cukai"),
    "totals.total": t("Payable total", "Jumlah perlu dibayar"),
    issueDate: t("Issue time (UTC ISO)", "Masa invois (ISO UTC)"),
    ...(record.retryOf !== undefined
      ? {
          "supplier.tin": t(
            "Supplier TIN (this invoice)",
            "TIN pembekal (invois ini)",
          ),
          "supplier.brn": t(
            "Supplier BRN (this invoice)",
            "BRN pembekal (invois ini)",
          ),
          "supplier.msic": t(
            "Supplier MSIC (this invoice)",
            "MSIC pembekal (invois ini)",
          ),
        }
      : {}),
  }
  const lineLabels: Record<string, string> = {
    description: t("Description", "Keterangan"),
    qty: t("Quantity", "Kuantiti"),
    unit: t("Unit", "Unit"),
    unitPrice: t("Unit price", "Harga unit"),
    discount: t("Discount", "Diskaun"),
    classification: t("Classification", "Pengelasan"),
    taxType: t("Tax type", "Jenis cukai"),
  }
  function label(f: string) {
    const m = /^lines\.(\d+)\.(\w+)$/.exec(f)
    return m
      ? t("Line", "Butiran") +
          " " +
          (Number(m[1]) + 1) +
          " · " +
          (lineLabels[m[2]] ?? m[2])
      : (labels[f] ?? f)
  }
  const fields = [
    ...Object.keys(labels).filter((f) => f !== "buyer.address"),
    ...d.lines.flatMap((_, i) =>
      Object.keys(lineLabels).map((k) => "lines." + i + "." + k),
    ),
  ]
  const mismatch = result.issues.find(
    (i) => i.code === "TOTAL_MISMATCH" && i.fix,
  )
  const changes = mismatch?.fix?.set ?? [],
    change = changes.find((c) => c.path === "totals.total") ?? changes[0]
  const current = change ? read(d, change.path) : undefined,
    target = typeof change?.value === "number" ? change.value : undefined
  const captured = record.capture?.total
  const rec = t("Review amounts", "Semak amaun")
  const heading =
    mode?.kind === "fix"
      ? mode.issue?.code === "TOTAL_MISMATCH"
        ? rec
        : fixLabel(mode.issue!, lang)
      : mode?.kind === "confirm"
        ? t("Confirm captured value", "Sahkan nilai yang dibaca")
        : mode?.issue
          ? t("Edit", "Edit") + " " + label(mode.field)
          : t("Edit invoice details", "Edit butiran invois")
  async function apply() {
    if (!mode || flight.current) return
    flight.current = true
    setWorking(true)
    setError("")
    try {
      let body: Record<string, unknown> = {
        action: mode.kind,
        revision: record.revision,
        field: mode.field,
      }
      if (mode.kind === "fix") body.code = mode.issue!.code
      else {
        const raw = value.trim()
        if (
          mode.kind === "confirm" &&
          (!raw || (mode.field === "buyer.type" && raw === "unknown"))
        )
          throw Error("REVIEW_VALUE")
        let parsed: unknown = raw || null
        if (raw && isMoney(mode.field)) parsed = toSen(raw)
        else if (raw && mode.field.endsWith(".qty")) {
          if (
            !/^\d+(\.\d+)?$/.test(raw) ||
            !Number.isFinite(Number(raw)) ||
            Number(raw) <= 0
          )
            throw Error("REVIEW_VALUE")
          parsed = Number(raw)
        } else if (mode.field === "buyer.address") parsed = read(d, mode.field)
        body = { ...body, value: parsed }
      }
      const next = await api(
        "drafts/" +
          record.id +
          (mode.field.startsWith("supplier.") ? "/retry/supplier" : "/review"),
        DraftRecord,
        "POST",
        mode.field.startsWith("supplier.")
          ? {
              revision: record.revision,
              field: mode.field.slice(9),
              value: value.trim(),
            }
          : body,
      )
      setMode(undefined)
      onBusy(false)
      onSaved(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : "ERROR")
    } finally {
      flight.current = false
      setWorking(false)
    }
  }
  const stale = [
    "STALE_REVISION",
    "NO_CURRENT_CHECK",
    "NO_CURRENT_FIX",
    "LOCKED",
    "STALE_OR_LOCKED",
  ].includes(error)
  async function reload() {
    if (flight.current) return
    flight.current = true
    setWorking(true)
    try {
      const latest = await api("drafts/" + record.id, DraftRecord)
      setMode(undefined)
      onBusy(false)
      onSaved(latest)
    } catch {
      setError("ERROR")
    } finally {
      flight.current = false
      setWorking(false)
    }
  }
  function issueAction(i: Issue) {
    const kind = i.fix
      ? "fix"
      : i.code === "LOW_CONFIDENCE"
        ? "confirm"
        : "edit"
    const field =
      i.field === "buyer.address" && kind === "edit"
        ? "buyer.address.line1"
        : i.field
    if (
      !Field.safeParse(field).success ||
      (kind === "edit" && !fields.includes(field))
    )
      return null
    return (
      <button
        type="button"
        className="issue-action"
        disabled={!enabled}
        onClick={() => start({ kind, field, issue: i })}
      >
        {kind === "fix"
          ? (i === mismatch ? rec : fixLabel(i, lang))
          : (kind === "confirm"
              ? t("Check captured value", "Semak nilai yang dibaca")
              : t("Review", "Semak")) +
            " · " +
            label(field)}
      </button>
    )
  }
  const originalReceipt = <OriginalReceipt record={record} bm={lang==="ms"}/>
  return (
    <section className="seller-corrections">
      <ExplanationButton key={lang + record.revision + JSON.stringify(result.issues)}
        draft={d} issues={result.issues} lang={lang} renderAction={issueAction} />
      {originalReceipt}
      {mismatch && target !== undefined && typeof current === "number" && (
        <div className="amount-review">
          <h3>{t("Check the difference", "Semak perbezaan")}</h3>
          <dl>
            <div>
              <dt>
                {change.path === "totals.total"
                  ? t("Saved payable total", "Jumlah perlu dibayar tersimpan")
                  : t("Saved subtotal", "Subjumlah tersimpan")}
              </dt>
              <dd>{formatRM(current)}</dd>
            </div>
            <div>
              <dt>{t("Calculated from lines", "Dikira daripada butiran")}</dt>
              <dd>{formatRM(target)}</dd>
            </div>
            <div>
              <dt>{t("Difference", "Perbezaan")}</dt>
              <dd>{formatRM(Math.abs(current - target))}</dd>
            </div>
          </dl>
        </div>
      )}
      {captured !== undefined && captured !== d.totals.total && (
        <p>
          {t("Originally captured total", "Jumlah asal yang dibaca")} ·{" "}
          {formatRM(captured)}
          <br />
          {t("Saved payable total", "Jumlah perlu dibayar tersimpan")} ·{" "}
          {d.totals.total === undefined ? "—" : formatRM(d.totals.total)}
        </p>
      )}
      <div className="invoice-edit-actions">
        <button
          type="button"
          disabled={!enabled}
          onClick={() => start({ kind: "edit", field: "buyer.type" })}
        >
          {t("Edit invoice details", "Edit butiran invois")}
        </button>
        <LineItemEditor {...{record,lang,enabled,onBusy,onSaved}} />
      </div>
      {mode && (
        <dialog
          ref={dialog}
          className="correction-dialog"
          aria-labelledby="correction-title"
          onCancel={(e) => {
            e.preventDefault()
            close()
          }}
        >
          <div className="correction-heading">
            <h2 id="correction-title">{heading}</h2>
            <button type="button" disabled={working} onClick={close} aria-label={t("Close", "Tutup")}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {originalReceipt}
          {mode.kind === "fix" ? (
            <>
              {mode.issue?.code === "TOTAL_MISMATCH" && (
                <>
                  <ul>
                    {d.lines.map((l, i) => (
                      <li key={i}>
                        {l.description ?? t("Line", "Butiran")} · {l.qty} ×{" "}
                        {l.unitPrice === undefined
                          ? "—"
                          : formatRM(l.unitPrice)}
                        {l.discount ? " − " + formatRM(l.discount) : ""} ={" "}
                        {l.qty !== undefined && l.unitPrice !== undefined
                          ? formatRM(lineSen(l.qty, l.unitPrice, l.discount))
                          : "—"}
                      </li>
                    ))}
                  </ul>
                  <p>
                    {t("Saved tax", "Cukai tersimpan")} ·{" "}
                    {d.totals.tax === undefined ? "—" : formatRM(d.totals.tax)}
                  </p>
                </>
              )}
              <ul>
                {mode.issue?.fix?.set.map((c) => (
                  <li key={c.path}>
                    {label(c.path)} ·{" "}
                    {isMoney(c.path)
                      ? formatRM(Number(read(d, c.path)))
                      : String(read(d, c.path) ?? "—")}{" "}
                    →{" "}
                    {isMoney(c.path)
                      ? formatRM(Number(c.value))
                      : String(c.value)}
                  </li>
                ))}
              </ul>
              <p>
                {t(
                  "Only the listed fields will change. Other checks stay open.",
                  "Hanya medan yang disenaraikan akan berubah. Semakan lain kekal terbuka.",
                )}
              </p>
            </>
          ) : (
            <>
              {mode.kind === "edit" && !mode.issue && (
                <InvoiceFieldPicker title={t("Field", "Medan")} field={mode.field}
                  fields={fields} label={label} onSelect={field => start({ ...mode, field })} />
              )}
              <label>
                {label(mode.field)}
                {isMoney(mode.field) ? " (RM)" : ""}
                {mode.field === "buyer.type" ? (
                  <select
                    data-field-input
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  >
                    <option value="unknown">
                      {t("Unknown", "Tidak diketahui")}
                    </option>
                    <option value="individual">
                      {t("Individual", "Individu")}
                    </option>
                    <option value="business">
                      {t("Business", "Syarikat")}
                    </option>
                  </select>
                ) : (
                  <input
                    data-field-input
                    value={value}
                    readOnly={mode.field === "buyer.address"}
                    onChange={(e) => setValue(e.target.value)}
                    inputMode={
                      isMoney(mode.field) || mode.field.endsWith(".qty")
                        ? "decimal"
                        : "text"
                    }
                  />
                )}
              </label>
              {mode.kind === "confirm" && (
                <p>
                  {t(
                    "Check the source before confirming this value.",
                    "Semak sumber asal sebelum mengesahkan nilai ini.",
                  )}
                </p>
              )}
            </>
          )}
          {error && (
            <p role="alert">
              {stale
                ? t(
                    "The saved draft changed. Reload before applying a correction.",
                    "Draf tersimpan telah berubah. Muat semula sebelum membetulkan.",
                  )
                : t(
                    "Could not save. Check the field and try again.",
                    "Gagal menyimpan. Semak medan dan cuba lagi.",
                  )}
            </p>
          )}
          <div className="correction-actions">
            {stale ? (
              <button type="button" onClick={reload} disabled={working}>
                {t("Reload current draft", "Muat semula draf")}
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={
                  working ||
                  (mode.kind === "confirm" &&
                    mode.field === "buyer.type" &&
                    value === "unknown")
                }
                onClick={apply}
              >
                {mode.kind === "fix" &&
                mode.issue?.code === "TOTAL_MISMATCH" &&
                target !== undefined
                  ? t("Confirm", "Sahkan") + " " + formatRM(target)
                  : mode.kind === "edit"
                    ? t("Save field", "Simpan medan")
                    : t("Confirm change", "Sahkan perubahan")}
              </button>
            )}
          </div>
        </dialog>
      )}
    </section>
  )
}
