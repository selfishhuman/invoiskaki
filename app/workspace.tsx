"use client"
import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { DraftRecord, ExtractResult } from "@/lib/schemas"
import { IMAGE_BYTES, TEXT_BYTES } from "@/lib/extract/limits"
import { api } from "./client"
import { Profile, useShell } from "./shell"
import { HomeCounts } from "./ledger"
import { copy } from "./copy"
export function Workspace({ liveAvailable }: { liveAvailable: boolean }) {
  const { lang, bm, scroll } = useShell(),
    t = copy[lang],
    router = useRouter()
  const [mode, setMode] = useState<"paste" | "upload">("paste"),
    [text, setText] = useState(""),
    [image, setImage] = useState<File>(),
    [busy, load] = useState(false)
  const [useOpenAI, setUseOpenAI] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const captureInFlight = useRef(false)
  const [message, setMessage] = useState<
    "error" | "miss" | "large" | "unsupported" | "aiError" | "limit" | "noOrder"
  >()
  async function capture(snap?: File) {
    if (captureInFlight.current) return
    captureInFlight.current = true
    load(true)
    setMessage(undefined)
    try {
      let input: unknown
      if (!snap && mode === "paste") {
        if (new TextEncoder().encode(text).length > TEXT_BYTES)
          throw Error("INPUT_TOO_LARGE")
        input = { text, source: "text" }
      } else {
        const f = snap ?? image
        if (!f) throw Error()
        if (f.size > IMAGE_BYTES) throw Error("INPUT_TOO_LARGE")
        const form = new FormData()
        form.set("image", f)
        input = form
      }
      const live = liveAvailable && useOpenAI
      const draft = await api("extract", ExtractResult, "POST", input, undefined, live)
      const record = await api("drafts", DraftRecord, "POST", draft)
      scroll.current = 0
      router.push("/review/" + record.id)
    } catch (e) {
      const code = e instanceof Error ? e.message : ""
      const messages = {
        AI_UNAVAILABLE: "aiError",
        AI_LIMIT: "limit",
        NO_ORDER: "noOrder",
        CACHE_MISS: "miss",
        INPUT_TOO_LARGE: "large",
        UNSUPPORTED_MEDIA: "unsupported",
      } as const
      setMessage(Object.hasOwn(messages, code) ? messages[code as keyof typeof messages] : "error")
      captureInFlight.current = false
      load(false)
    }
  }
  return (
    <>
      <HomeCounts onCapture={(trigger) => {
        trigger.focus({ preventScroll: true })
        dialog.current?.showModal()
      }} />
      <dialog
        id="capture-order"
        ref={dialog}
        className="capture-dialog"
        aria-labelledby="capture-heading"
        onClose={() => setUseOpenAI(false)}
        onCancel={(event) => {
          if (captureInFlight.current) event.preventDefault()
        }}
      >
        <header className="capture-dialog-heading">
          <h2 id="capture-heading">{bm ? "Baca pesanan" : "Capture an order"}</h2>
          <button type="button" className="secondary" disabled={busy} onClick={() => dialog.current?.close()}>
            {bm ? "Tutup" : "Close"}
          </button>
        </header>
        <div className="capture capture-dialog-content">
          <p>{t.hint}</p>
          {liveAvailable && (
            <label className="capture-ai">
              <input type="checkbox" checked={useOpenAI} disabled={busy} onChange={(event) => setUseOpenAI(event.target.checked)} />
              <span>
                {bm ? "Gunakan OpenAI untuk teks atau resit baharu" : "Use OpenAI for new text or receipts"}
                <small>{bm ? "Teks atau resit baharu mungkin dihantar ke OpenAI." : "New text or receipts may be sent to OpenAI."}</small>
              </span>
            </label>
          )}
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
              if (f) void capture(f)
            }}
          />
          <small>
            {useOpenAI && liveAvailable
              ? bm ? "Demo langsung · Semak hasil sebelum menghantar." : "Live demo · Review the extracted details before submitting."
              : liveAvailable ? t.liveOff : t.liveUnavailable}
          </small>
          {message && (
            <p role="alert" className="notice">
              {message === "miss" && liveAvailable && !useOpenAI ? t.missOptIn : t[message]}
            </p>
          )}
          <div className="capture-tabs" role="group" aria-label={t.choose}>
            {(["paste", "upload"] as const).map((m) => (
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
          {mode === "paste" ? (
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
            disabled={busy || (mode === "paste" ? !text.trim() : !image)}
            onClick={() => void capture()}
          >
            {busy ? t.loading : t.create + "  →"}
          </button>
        </div>
      </dialog>
      <div className="columns capture-section">
        <aside>
          <section className="card">
            <h2>{bm ? "Ringkasan" : "Overview"}</h2>
            <Profile />
          </section>
          <p className="steps">
            {bm
              ? "Baca → Semak → Hantar demo"
              : "Read → Check → Submit demo"}
          </p>
        </aside>
      </div>
    </>
  )
}
