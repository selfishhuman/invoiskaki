"use client"
import Link from "next/link"
import { useCallback, useState } from "react"
import { DraftRecord } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { api, useResource } from "./client"
import { LoadState, useShell } from "./shell"
import { DraftCheck } from "./draft-check"
import { copy } from "./copy"
const amount = (v?: number) => (v === undefined ? "—" : formatRM(v))
export function Review({ id }: { id: string }) {
  const r = useResource("drafts/" + encodeURIComponent(id), DraftRecord)
  const { bm } = useShell()
  return (
    <section className="detail">
      <Link href="/invoices" className="back" scroll={false}>
        ← {bm ? "Semua invois" : "All invoices"}
      </Link>
      {r.data ? <Editor key={id} initial={r.data} /> : <LoadState {...r} />}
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
  const onFresh = useCallback(
    (next: DraftRecord) => {
      // Leave the seller's unsaved edit and its base revision intact for conflict handling.
      if (
        busy ||
        name !== (record.draft.buyer.name ?? "") ||
        next.revision <= record.revision
      )
        return
      setRecord(next)
      setName(next.draft.buyer.name ?? "")
    },
    [name, busy, record],
  )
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
      <h1>{record.invoiceNo}</h1>
      <p>
        {t.draft} ·{" "}
        {new Intl.DateTimeFormat(bm ? "ms-MY" : "en-MY", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kuala_Lumpur",
        }).format(new Date(record.updatedAt))}
      </p>
      <DraftCheck
        key={record.revision}
        record={record}
        lang={lang}
        onFresh={onFresh}
      />
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label>
          {t.buyer}
          <input
            value={name}
            maxLength={500}
            disabled={busy}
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
        <p>{t.note}</p>
        <button
          className="primary"
          disabled={busy || name === (d.buyer.name ?? "")}
        >
          {busy ? t.wait : t.save}
        </button>
      </form>
    </>
  )
}
