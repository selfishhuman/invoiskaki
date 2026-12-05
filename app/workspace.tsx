"use client"

import { useEffect, useState } from "react"
import { z } from "zod"
import { ApiError, DraftRecord, Summary } from "@/lib/schemas"
import { formatRM } from "@/lib/money"
import { Fixture } from "@/lib/fixture-schema"
import { DraftCheck } from "./draft-check"

const copy = {
  en: {
    demo: "Demo · No filing",
    heading: "Start an invoice",
    hint: "Choose a sample order. Your draft stays on the local demo server.",
    sample: "Sample orders",
    saved: "Saved drafts",
    empty: "Your drafts will appear here.",
    create: "Create draft",
    back: "All orders",
    total: "Order total",
    buyer: "Buyer name",
    save: "Save changes",
    savedOk: "Draft saved.",
    draft: "Draft",
    loading: "Loading…",
    error: "Could not load or save. Please try again.",
    stale:
      "Another edit was saved. Reopen the draft to see the latest version.",
    note: "Save edits to recheck this draft. Submission is unavailable.",
    lines: "Order details",
    unknown: "Unnamed buyer",
    choose: "Select an order",
    photo: "Receipt",
    text: "Text",
    wait: "Please wait…",
  },
  ms: {
    demo: "Demo · Tiada penghantaran rasmi",
    heading: "Mulakan invois",
    hint: "Pilih contoh pesanan untuk membuat draf pada pelayan tempatan.",
    sample: "Contoh pesanan",
    saved: "Draf disimpan",
    empty: "Draf anda akan dipaparkan di sini.",
    create: "Cipta draf",
    back: "Semua pesanan",
    total: "Jumlah pesanan",
    buyer: "Nama pembeli",
    save: "Simpan perubahan",
    savedOk: "Draf disimpan.",
    draft: "Draf",
    loading: "Memuatkan…",
    error: "Gagal memuatkan atau menyimpan. Sila cuba lagi.",
    stale: "Draf telah berubah. Buka semula untuk melihat versi terkini.",
    note: "Simpan perubahan untuk menyemak semula draf. Penghantaran belum tersedia.",
    lines: "Butiran pesanan",
    unknown: "Pembeli tanpa nama",
    choose: "Pilih pesanan",
    photo: "Resit",
    text: "Teks",
    wait: "Sila tunggu…",
  },
}
async function api<T extends z.ZodType>(
  url: string,
  schema: T,
  method = "GET",
  data?: unknown,
): Promise<z.output<T>> {
  const res = await fetch("/api/" + url, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  })
  const payload: unknown = await res.json()
  if (!res.ok) throw new Error(ApiError.parse(payload).error.code)
  return schema.parse(payload)
}
const amount = (n?: number) => (n === undefined ? "—" : formatRM(n))
export function Workspace() {
  const [lang, setLang] = useState<"en" | "ms">("en")
  const [samples, setSamples] = useState<Fixture[]>([])
  const [selected, select] = useState(0)
  const [drafts, setDrafts] = useState<Summary[]>([])
  const [record, setRecord] = useState<DraftRecord>()
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState<"error" | "stale" | "savedOk">()
  const t = copy[lang]
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  useEffect(() => {
    let current = true
    Promise.all([
      api("fixtures", z.array(Fixture)),
      api("drafts", z.array(Summary)),
    ])
      .then(([samples, rows]) => {
        if (current) {
          setSamples(samples)
          setDrafts(rows)
        }
      })
      .catch(() => {
        if (current) setMessage("error")
      })
      .finally(() => {
        if (current) setBusy(false)
      })
    return () => {
      current = false
    }
  }, [])
  async function work(
    action: () => Promise<DraftRecord | undefined>,
    saving = false,
  ) {
    setBusy(true)
    setMessage(undefined)
    try {
      const next = await action()
      setRecord(next)
      setName(next?.draft.buyer.name ?? "")
      if (saving) setMessage("savedOk")
      else window.scrollTo(0, 0)
    } catch (error) {
      setMessage(
        error instanceof Error && error.message === "STALE_REVISION"
          ? "stale"
          : "error",
      )
    } finally {
      setBusy(false)
    }
  }
  const sample = samples[selected]
  const d = record?.draft
  return (
    <>
      <header>
        <div className="wrap top">
          <strong>
            <img src="/icon.svg" alt="" width="40" height="40" />
            InvoisKaki
          </strong>
          <div className="lang">
            {(["en", "ms"] as const).map((l) => (
              <button
                key={l}
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
              >
                {l === "en" ? "EN" : "BM"}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="wrap">
        <span className="badge">{t.demo}</span>
        {message && (
          <p role="status" className="notice">
            {t[message]}{" "}
            {message === "error" && !sample && (
              <button onClick={() => location.reload()}>↻ {t.back}</button>
            )}
          </p>
        )}
        {record && d ? (
          <section className="detail">
            <button
              className="back"
              disabled={busy}
              onClick={() =>
                work(async () => {
                  setDrafts(await api("drafts", z.array(Summary)))
                  return undefined
                })
              }
            >
              ← {t.back}
            </button>
            <h1>{record.invoiceNo}</h1>
            <p>
              {t.draft} ·{" "}
              {new Intl.DateTimeFormat(lang === "en" ? "en-MY" : "ms-MY", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Kuala_Lumpur",
              }).format(new Date(record.updatedAt))}
            </p>
            <DraftCheck
              key={record.id + ":" + record.revision}
              record={record}
              lang={lang}
            />
            <form
              className="card"
              onSubmit={(e) => {
                e.preventDefault()
                void work(
                  () =>
                    api("drafts/" + record.id, DraftRecord, "PUT", {
                      revision: record.revision,
                      draft: { ...d, buyer: { ...d.buyer, name } },
                      confirmed: record.confirmed,
                    }),
                  true,
                )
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
                    setMessage(undefined)
                  }}
                />
              </label>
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
              <p>{t.note}</p>
              <button
                className="primary"
                disabled={busy || name === (d.buyer.name ?? "")}
              >
                {busy ? t.wait : t.save}
              </button>
            </form>
          </section>
        ) : (
          <>
            <h1>{t.heading}</h1>
            <p>{t.hint}</p>
            <div className="columns">
              <section className="card">
                <h2>{t.sample}</h2>
                <fieldset disabled={busy}>
                  <legend className="sr-only">{t.choose}</legend>
                  {samples.map((f, i) => (
                    <label className="option" key={f.id}>
                      <input
                        type="radio"
                        name="sample"
                        checked={selected === i}
                        onChange={() => select(i)}
                      />
                      <span>
                        {lang === "en" ? f.title : f.titleMs}
                        <small>
                          {f.input.source === "whatsapp"
                            ? "WhatsApp"
                            : f.input.kind === "image"
                              ? t.photo
                              : t.text}
                        </small>
                      </span>
                      <b>{amount(f.draft.totals.total)}</b>
                    </label>
                  ))}
                </fieldset>
                <button
                  className="primary"
                  disabled={!sample || busy}
                  onClick={() =>
                    work(() =>
                      api("drafts", DraftRecord, "POST", {
                        draft: sample.draft,
                        derivedFields: sample.derivedFields,
                      }),
                    )
                  }
                >
                  {busy ? t.loading : t.create + "  →"}
                </button>
              </section>
              <section className="card saved">
                <h2>
                  {t.saved} <small>{drafts.length}</small>
                </h2>
                {!drafts.length && <p>{busy ? t.loading : t.empty}</p>}
                {drafts.map((row) => (
                  <button
                    className="row"
                    key={row.id}
                    disabled={busy}
                    onClick={() =>
                      work(() => api("drafts/" + row.id, DraftRecord))
                    }
                  >
                    <span>
                      {row.buyerName || t.unknown}
                      <small>{row.invoiceNo}</small>
                    </span>
                    <b>{amount(row.total)} ›</b>
                  </button>
                ))}
              </section>
            </div>
          </>
        )}
      </main>
    </>
  )
}
