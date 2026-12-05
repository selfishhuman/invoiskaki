"use client"
import { useRef, useState } from "react"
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
export function Workspace() {
  const { lang, bm, scroll } = useShell(),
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
  const live = useLive()
  const camera = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<
    "error" | "miss" | "large" | "unsupported" | "aiError" | "noOrder" | "limit" | "badPdf"
  >()
  async function capture(snap?: File) {
    load(true)
    setMessage(undefined)
    try {
      let input: unknown
      if (!snap && mode === "sample") input = { fixtureId: sample.id }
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
        live && (mode !== "sample" || !!snap),
      )
      const record = await api("drafts", DraftRecord, "POST", draft)
      scroll.current = 0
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
      <div className="eyebrow">
        {bm ? "01 / BACA PESANAN" : "01 / READ AN ORDER"}
      </div>
      <h1>{bm ? "Daripada mesej ke invois." : "From chat to invoice."}</h1>
      <p>
        {live
          ? bm
            ? "Tampal mesej WhatsApp atau pilih resit atau nota suara. Input baharu dihantar ke OpenAI apabila anda mencipta draf. Gunakan bahan yang anda dibenarkan kongsi."
            : "Paste a WhatsApp message or choose a receipt or voice note. Creating a draft sends new inputs to OpenAI. Only use material you may share."
          : t.hint}
      </p>
      <p className="notice">{bm ? "Resit JPG, PNG atau PDF disimpan bersama draf pada pelayan demo untuk semakan penjual." : "Uploaded JPG, PNG and PDF receipts are saved with the draft on this demo server for seller review."}</p>
      <div className="columns">
        <section className="card capture">
          <h2>{bm ? "Baca pesanan" : "Capture an order"}</h2>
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
          {message && (
            <p role="alert" className="notice">
              {t[message]}
            </p>
          )}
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

        <aside>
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
