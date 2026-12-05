"use client"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { DraftRecord, ReviewAction } from "@/lib/schemas"
import { formatRM, toSen } from "@/lib/money"
import { api } from "./client"

export function LineItemEditor({
  record,
  lang,
  enabled,
  onBusy,
  onSaved,
}: {
  record: DraftRecord
  lang: "en" | "ms"
  enabled: boolean
  onBusy: (v: boolean) => void
  onSaved: (r: DraftRecord) => void
}) {
  const t = (en: string, ms: string) => (lang === "ms" ? ms : en)
  const [mode, setMode] = useState<"addLine" | "removeLine">(),
    [index, select] = useState(0)
  const [problem, report] = useState(""),
    [saving, wait] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null),
    flight = useRef(false)
  useEffect(() => {
    if (!mode) return
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [mode])
  function close() {
    if (!flight.current) {
      setMode(undefined)
      onBusy(false)
    }
  }
  function open(next: NonNullable<typeof mode>) {
    report("")
    select(0)
    setMode(next)
    onBusy(true)
  }
  const stale = ["STALE_REVISION", "LOCKED"].includes(problem)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mode || flight.current) return
    flight.current = true
    wait(true)
    report("")
    try {
      let next: DraftRecord
      if (stale) next = await api("drafts/" + record.id, DraftRecord)
      else {
        const f = new FormData(event.currentTarget),
          get = (k: string) => String(f.get(k) ?? "").trim()
        const qty = get("qty")
        if (qty && !/^\d+(?:\.\d+)?$/.test(qty)) throw Error("REVIEW_VALUE")
        const body = ReviewAction.parse(
          mode === "removeLine"
            ? { action: mode, revision: record.revision, index }
            : {
                action: mode,
                revision: record.revision,
                item: {
                  description: get("description"),
                  unit: get("unit") || undefined,
                  qty: qty ? Number(qty) : undefined,
                  unitPrice: get("price") ? toSen(get("price")) : undefined,
                  discount: get("discount")
                    ? toSen(get("discount"))
                    : undefined,
                },
              },
        )
        next = await api(
          "drafts/" + record.id + "/review",
          DraftRecord,
          "POST",
          body,
        )
      }
      setMode(undefined)
      onBusy(false)
      onSaved(next)
    } catch (e) {
      report(e instanceof Error ? e.message : "ERROR")
    } finally {
      flight.current = false
      wait(false)
    }
  }
  const add = t("Add item", "Tambah item"),
    remove = t("Remove item", "Buang item")
  return (
    <>
      <button
        type="button"
        disabled={!enabled || record.draft.lines.length >= 1000}
        onClick={() => open("addLine")}
      >
        {add}
      </button>
      <button
        type="button"
        className="remove-item"
        disabled={!enabled || !record.draft.lines.length}
        onClick={() => open("removeLine")}
      >
        {remove}
      </button>
      {mode && (
        <dialog
          ref={dialog}
          className="correction-dialog"
          aria-labelledby="item-heading"
          onCancel={(e) => {
            e.preventDefault()
            close()
          }}
        >
          <div className="correction-heading">
            <h2 id="item-heading">{mode === "addLine" ? add : remove}</h2>
            <button type="button" disabled={saving} onClick={close} aria-label={t("Close", "Tutup")}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <p>
            {t(
              "The saved invoice total stays unchanged. Review any difference after saving.",
              "Jumlah invois tersimpan kekal sama. Semak sebarang perbezaan selepas menyimpan.",
            )}
          </p>
          <form onSubmit={save}>
            {mode === "addLine" ? (
              <>
                <label>
                  {t("Item description", "Keterangan item")}
                  <input
                    autoFocus
                    name="description"
                    required
                    maxLength={500}
                  />
                </label>
                <p>
                  {t(
                    "Enter only values you can verify. Leave unknown values blank.",
                    "Masukkan nilai yang dapat disahkan sahaja. Biarkan nilai yang tidak diketahui kosong.",
                  )}
                </p>
                <label>
                  {t("Quantity", "Kuantiti")}
                  <input name="qty" inputMode="decimal" />
                </label>
                <label>
                  {t("Unit", "Unit")}
                  <input name="unit" maxLength={500} />
                </label>
                <label>
                  {t("Unit price (RM)", "Harga unit (RM)")}
                  <input name="price" inputMode="decimal" />
                </label>
                <label>
                  {t("Line discount (RM)", "Diskaun item (RM)")}
                  <input name="discount" inputMode="decimal" />
                </label>
              </>
            ) : (
              <label>
                {t("Item to remove", "Item untuk dibuang")}
                <select
                  autoFocus
                  value={index}
                  onChange={(e) => select(Number(e.target.value))}
                >
                  {record.draft.lines.map((l, i) => (
                    <option key={i} value={i}>
                      {i + 1}.{" "}
                      {l.description || t("Unnamed item", "Item tanpa nama")} ·{" "}
                      {l.qty ?? "—"} ×{" "}
                      {l.unitPrice === undefined ? "—" : formatRM(l.unitPrice)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {problem && (
              <p role="alert">
                {stale
                  ? t(
                      "The draft changed. Reload it before editing.",
                      "Draf telah berubah. Muat semula sebelum mengedit.",
                    )
                  : t(
                      "Could not save. Check the item and amounts, then try again.",
                      "Gagal menyimpan. Semak item dan amaun, kemudian cuba lagi.",
                    )}
              </p>
            )}
            <div className="correction-actions">
              <button
                className="primary"
                type="submit"
                formNoValidate={stale}
                disabled={saving}
              >
                {stale
                  ? t("Reload current draft", "Muat semula draf")
                  : mode === "addLine"
                    ? t("Save item", "Simpan item")
                    : t("Confirm removal", "Sahkan pembuangan")}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  )
}
