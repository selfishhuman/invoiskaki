"use client"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { z } from "zod"
import { DraftRecord, ExtractResult } from "@/lib/schemas"
import { Fixture } from "@/lib/fixture-schema"
import { formatRM } from "@/lib/money"
import { IMAGE_BYTES, TEXT_BYTES } from "@/lib/extract/limits"
import { api, useResource } from "./client"
import { Profile, LoadState, useShell } from "./shell"
import Link from "next/link"
import { HomeCounts } from "./ledger"
import { useLive } from "./use-live"
import { copy } from "./copy"
const catalog = z.array(Fixture),
  amount = (v?: number) => (v === undefined ? "—" : formatRM(v))
export function Workspace({ sources }: { sources: Record<string, string> }) {
  const { lang, bm, scroll, ledgerListScroll, setSelectedInvoiceId } = useShell(),
    t = copy[lang],
    router = useRouter()
  const choices = useResource("fixtures", catalog),
    samples = choices.data ?? []
  const [selected, select] = useState(0),
    sample = samples[selected]
  const [mode, setMode] = useState<"sample" | "paste" | "upload" | "voice">(
      "sample",
    ),
    [text, setText] = useState(""),
    [image, setImage] = useState<File>(),
    [busy, load] = useState(false)
  const [objectURL, setObjectURL] = useState("")
  useEffect(() => {
    if (mode !== "upload" || !image || !["image/jpeg", "image/png"].includes(image.type) || image.size > IMAGE_BYTES) { setObjectURL(""); return }
    const url = URL.createObjectURL(image)
    setObjectURL(url)
    return () => URL.revokeObjectURL(url)
  }, [mode, image])
  const [showExample, setShowExample] = useState(true)
  const picker = useRef<HTMLInputElement>(null)
  const receiptSample = samples.find(f => f.id === "04-handwritten-receipt")
  function chooseReceipt(file?: File) {
    if (!file) return
    setImage(file)
    setMode("upload")
    setShowExample(false)
    setMessage(undefined)
  }
  const live = useLive()
  const camera = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<
    "error" | "miss" | "large" | "unsupported" | "aiError" | "noOrder" | "limit" | "badPdf"
  >()
  async function capture(snap?: File, fixtureId?: string) {
    load(true)
    setMessage(undefined)
    try {
      let input: unknown
      if (fixtureId || (!snap && mode === "sample")) input = { fixtureId: fixtureId || sample.id }
      else if (!snap && mode === "paste") {
        if (new TextEncoder().encode(text).length > TEXT_BYTES)
          throw Error("INPUT_TOO_LARGE")
        input = { text, source: "whatsapp" }
      } else {
        const f = snap ?? image
        if (!f) throw Error()
        if (f.size > IMAGE_BYTES) throw Error("INPUT_TOO_LARGE")
        const form = new FormData()
        form.set(!snap && mode === "voice" ? "audio" : "image", f)
        input = form
      }
      if(input instanceof FormData && input.has("image")){
        const record=await api("receipt-capture",DraftRecord,"POST",input,undefined,live)
        setSelectedInvoiceId(record.id)
        ledgerListScroll.current=0
        scroll.current=0
        router.push("/review/"+record.id)
        return
      }
      const draft = await api(
        "extract",
        ExtractResult,
        "POST",
        input,
        undefined,
        live && !fixtureId && (mode !== "sample" || !!snap),
      )
      const record = await api("drafts", DraftRecord, "POST", draft)
      setSelectedInvoiceId(record.id)
      scroll.current = 0
      ledgerListScroll.current = 0
      router.push("/review/" + record.id)
    } catch (e) {
      const code = e instanceof Error ? e.message : ""
      setMessage(
        code === "BAD_PDF" ? "badPdf" : code === "AI_UNAVAILABLE"
          ? "aiError"
          : code === "AI_LIMIT"
            ? "limit"
            : code === "NO_ORDER"
              ? "noOrder"
              : code === "CACHE_MISS"
                ? "miss"
                : code === "INPUT_TOO_LARGE"
                  ? "large"
                  : code === "UNSUPPORTED_MEDIA"
                    ? "unsupported"
                    : "error",
      )
      load(false)
    }
  }
  return (
    <>
      <div className="capture-workbench">
        <div className="capture-title"><h1>{bm ? "Rakam pesanan" : "Capture an order"}</h1></div>
        <section className="source-pane" aria-label={bm ? "Pratonton sumber" : "Source preview"}>
          <div className="source-label"><span>{showExample ? (bm ? "Resit contoh" : "Sample receipt") : (bm ? "Dokumen sumber" : "Source document")}</span><span>{showExample ? (bm ? "Tulisan tangan" : "Handwritten") : mode === "sample" ? (bm ? "Contoh" : "Sample") : mode === "paste" ? "WhatsApp" : (bm ? "Fail tempatan" : "Local file")}</span></div>
          <div className="source-stage">
            {showExample || mode === "sample" && sample?.input.kind === "image" || mode === "upload" && objectURL ? (
              <img className={"source-photo" + (showExample || mode === "sample" ? " example-photo" : "")} src={mode === "upload" ? objectURL : "/samples/04-handwritten-receipt.png"} alt={mode === "upload" ? image?.name : (bm ? "Resit tulisan tangan" : "Handwritten sample receipt")} />
            ) : <article className="source-paper">
              <div className="paper-kicker"><i aria-hidden="true"/> {mode === "sample" ? (sample?.input.source === "whatsapp" ? "WhatsApp" : (bm ? "Pesanan" : "Order")) : mode === "paste" ? "WhatsApp" : (bm ? "Lampiran" : "Attachment")}</div>
              <h2>{mode === "sample" ? (bm ? sample?.titleMs : sample?.title) : mode === "paste" ? (bm ? "Mesej pesanan" : "Order message") : (image?.name || (bm ? "Pilih fail" : "Choose a file"))}</h2>
              <div className="transcript">{mode === "sample" && sample ? (sources[sample.id] || "").trim().split(/\r?\n/).map((line, i) => <p key={i}>{line}</p>) : <p>{mode === "paste" ? (text || (bm ? "Mesej anda akan muncul di sini." : "Your pasted message will appear here.")) : (bm ? "Semak fail sebelum mencipta draf." : "Review your attachment before creating a draft.")}</p>}</div>
            </article>}
          </div>
          <div className="source-footer"><span>{showExample ? "04-handwritten-receipt.png" : mode === "sample" ? sample?.input.file : image?.name || (bm ? "Input pesanan" : "Order input")}</span>{(showExample || mode === "sample" && sample?.input.kind === "image") && <a href="/samples/04-handwritten-receipt.png" target="_blank" rel="noreferrer">{bm ? "Buka resit ↗" : "Open receipt ↗"}</a>}</div>
        </section>
        <section className="capture-intro">
          <p>{bm ? "Mulakan dengan gambar resit. Semak butiran pembeli dan jumlah sebelum menghantar invois demo." : "Start with a receipt photo. Check the buyer and total against the original before submitting your demo invoice."}</p>
          <dl className="file-spec"><div><dt>{bm ? "Format fail" : "File format"}</dt><dd>JPEG / PNG / PDF</dd></div><div><dt>{bm ? "Saiz maksimum" : "Maximum size"}</dt><dd>{IMAGE_BYTES / 1024 ** 2} MiB</dd></div></dl>
          <small>{live ? (bm ? "Input baharu dihantar ke OpenAI apabila anda mencipta draf." : "Creating a draft sends new inputs to OpenAI.") : (bm ? "Demo luar talian. Gunakan resit contoh asal untuk padanan." : "Offline demo. Upload the original sample receipt for a match.")}</small>
      <p className="notice">{bm ? "Resit JPG, PNG atau PDF disimpan bersama draf pada pelayan demo untuk semakan penjual." : "Uploaded JPG, PNG and PDF receipts are saved with the draft on this demo server for seller review."}</p>
          <div className="capture-quick">
          <input hidden ref={picker} type="file" accept="image/jpeg,image/png,application/pdf" onChange={e => { chooseReceipt(e.target.files?.[0]); e.target.value = "" }} />
          <button className="primary" disabled={busy} onClick={() => picker.current?.click()}>{mode === "upload" && image ? (bm ? "Tukar fail" : "Change file") : (bm ? "Muat naik resit" : "Upload receipt")}</button>
          {mode === "upload" && image ? <button className="quick-link" disabled={busy} onClick={() => void capture()}>{busy ? t.loading : (bm ? "Semak resit" : "Review receipt")} →</button> : <button className="quick-link" disabled={!receiptSample || busy} onClick={() => void capture(undefined, receiptSample!.id)}>{busy ? t.loading : (bm ? "Gunakan resit contoh" : "Use sample receipt")}</button>}
          </div>
          {message && <p role="alert" className="notice">{t[message]}</p>}
        </section>
        <section className="card capture">
          <h2>{bm ? "Sumber pesanan lain" : "Other order sources"}</h2>      <p>
        {live
          ? bm
            ? "Tampal mesej WhatsApp atau pilih resit atau nota suara. Input baharu dihantar ke OpenAI apabila anda mencipta draf. Gunakan bahan yang anda dibenarkan kongsi."
            : "Paste a WhatsApp message or choose a receipt or voice note. Creating a draft sends new inputs to OpenAI. Only use material you may share."
          : t.hint}
      </p>
          <button
            className="primary camera"
            disabled={busy}
            onClick={() => camera.current?.click()}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden
            >
              <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            {bm ? "Ambil gambar pesanan" : "Snap order"}
          </button>
          <input
            hidden
            ref={camera}
            type="file"
            capture="environment"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (f && live) {
                setShowExample(false)
                setMode("upload")
                setImage(f)
              } else if (f) void capture(f)
            }}
          />
          <small>
            {live
              ? bm
                ? "AI langsung · Contoh diproses di luar talian."
                : "Live AI · Samples always work offline."
              : bm
                ? "Demo luar talian · Gunakan contoh asal untuk padanan."
                : "Offline demo · Use original sample inputs for a match."}
          </small>
          {message && mode !== "upload" && <p className="notice">{t[message]}</p>}
          <div className="capture-tabs" role="group" aria-label={t.choose}>
            {(["sample", "paste", "upload", "voice"] as const)
              .filter((m) => m !== "voice" || live)
              .map((m) => (
                <button
                  type="button"
                  key={m}
                  disabled={busy}
                  aria-pressed={mode === m}
                  onClick={() => {
                    setShowExample(false)
                    setMode(m)
                    setMessage(undefined)
                    if (m !== mode) setImage(undefined)
                  }}
                >
                  {t[m]}
                </button>
              ))}
          </div>
          {mode === "sample" ? (
            <fieldset disabled={busy}>
              {!choices.data && <LoadState {...choices} />}
              <legend className="sr-only">{t.choose}</legend>
              {samples.map((f, i) => (
                <label className="option" key={f.id}>
                  <input
                    type="radio"
                    name="sample"
                    checked={selected === i}
                    onChange={() => { select(i); setShowExample(false) }}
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
              {mode === "voice" ? t.audioFile : t.file}
              {image && <small>{image.name}</small>}
              <input
                key={mode}
                type="file"
                accept={
                  mode === "voice"
                    ? ".ogg,.opus,.m4a,.mp4,.webm,.wav,.mp3"
                    : "image/png,image/jpeg,application/pdf,.pdf"
                }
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
            onClick={() => void capture()}
          >
            {busy ? t.loading : t.create + "  →"}
          </button>
        </section>

        <aside className="workspace-overview">
          <section className="card">
            <h2>{bm ? "Ringkasan" : "Overview"}</h2>
            <HomeCounts />
            <Link href="/consolidation">{bm ? "Senarai penyatuan" : "Consolidation queue"} →</Link>
            <Profile />
          </section>
          <p className="steps">
            {bm ? "Baca → Semak → Hantar demo" : "Read → Check → Submit demo"}
          </p>
        </aside>
      </div>
    </>
  )
}
