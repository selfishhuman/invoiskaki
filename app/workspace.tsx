"use client"

import { useEffect, useState } from "react"
import { z } from "zod"
import { ApiError, DraftRecord, ExtractResult, Summary } from "@/lib/schemas"
import { IMAGE_BYTES, TEXT_BYTES } from "@/lib/extract/limits"
import { formatRM } from "@/lib/money"
import { Fixture } from "@/lib/fixture-schema"
import { DraftCheck } from "./draft-check"

const copy = {
  en: {
    demo: "Demo · No filing",
    heading: "Start an invoice",
    hint: "Choose a sample, paste its order text or upload the original receipt. Your draft stays on the local demo server.",
    paste: "Paste text",
    upload: "Receipt image",
    cache: "Offline demo",
    chat: "Order text",
    file: "Choose a PNG or JPEG",
    calculated: "Calculated from items",
    miss: "No match in the offline demo. Choose a sample or use its original text or image.",
    large: "Use up to 64 KiB of text or a 4 MiB image.",
    unsupported: "Choose a PNG or JPEG image.",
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
    hint: "Pilih contoh, tampal teks pesanan atau muat naik resit asal. Draf anda kekal pada pelayan tempatan.",
    paste: "Tampal teks",
    upload: "Gambar resit",
    cache: "Demo luar talian",
    chat: "Teks pesanan",
    file: "Pilih PNG atau JPEG",
    calculated: "Dikira daripada item",
    miss: "Tiada padanan dalam demo luar talian. Pilih contoh atau gunakan teks atau gambar asalnya.",
    large: "Gunakan teks sehingga 64 KiB atau gambar sehingga 4 MiB.",
    unsupported: "Pilih gambar PNG atau JPEG.",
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
    headers:
      data instanceof FormData ? {} : { "Content-Type": "application/json" },
    body: data instanceof FormData ? data : JSON.stringify(data),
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
  const [mode, setMode] = useState<"sample" | "paste" | "upload">("sample")
  const [text, setText] = useState("")
  const [image, setImage] = useState<File>()
  const [drafts, setDrafts] = useState<Summary[]>([])
  const [record, setRecord] = useState<DraftRecord>()
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState<
    "error" | "stale" | "savedOk" | "miss" | "large" | "unsupported"
  >()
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
      const code = error instanceof Error ? error.message : ""
      setMessage(
        code === "CACHE_MISS"
          ? "miss"
          : code === "INPUT_TOO_LARGE"
            ? "large"
            : code === "UNSUPPORTED_MEDIA"
              ? "unsupported"
              : code === "STALE_REVISION"
                ? "stale"
                : "error",
      )
    } finally {
      setBusy(false)
    }
  }
  const sample = samples[selected]
  async function capture() {
    let input: unknown
    if (mode === "sample") input = { fixtureId: sample.id }
    else if (mode === "paste") {
      if (new TextEncoder().encode(text).length > TEXT_BYTES)
        throw Error("INPUT_TOO_LARGE")
      input = { text, source: "text" }
    } else {
      if (!image) throw Error()
      if (image.size > IMAGE_BYTES) throw Error("INPUT_TOO_LARGE")
      const form = new FormData()
      form.set("image", image)
      input = form
    }
    const extracted = await api("extract", ExtractResult, "POST", input)
    const created = await api("drafts", DraftRecord, "POST", extracted)
    setImage(undefined)
    setText("")
    return created
  }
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
          </section>
        ) : (
          <>
            <h1>{t.heading}</h1>
            <p>{t.hint}</p>
            <div className="columns">
              <section className="card">
                <small>{t.cache}</small>
                <div
                  className="capture-tabs"
                  role="group"
                  aria-label={t.choose}
                >
                  {(["sample", "paste", "upload"] as const).map((m) => (
                    <button
                      type="button"
                      key={m}
                      disabled={busy}
                      aria-pressed={mode === m}
                      onClick={() => {
                        setMode(m)
                        setMessage(undefined)
                        if (m !== "upload") setImage(undefined)
                      }}
                    >
                      {t[m]}
                    </button>
                  ))}
                </div>
                {mode === "sample" ? (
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
                ) : mode === "paste" ? (
                  <label className="capture-input">
                    {t.chat}
                    <textarea
                      disabled={busy}
                      value={text}
                      rows={5}
                      onChange={(e) => setText(e.target.value)}
                    />
                  </label>
                ) : (
                  <label className="capture-input">
                    {t.file}
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      disabled={busy}
                      onChange={(e) => setImage(e.target.files?.[0])}
                    />
                  </label>
                )}
                <button
                  className="primary"
                  disabled={
                    busy ||
                    (mode === "sample"
                      ? !sample
                      : mode === "paste"
                        ? !text.trim()
                        : !image)
                  }
                  onClick={() => work(capture)}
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
