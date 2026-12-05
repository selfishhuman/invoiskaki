"use client"
import { useEffect, useState } from "react"
import { buyerMessage } from "@/lib/explain"
import {
  DraftRecord,
  RequestResult,
  RequestHistory,
  RevokeResult,
  type Validation,
} from "@/lib/schemas"
import { api, useResource } from "./client"

export function RequestPanel({
  record,
  fields,
  lang,
  onFresh,
}: {
  record: DraftRecord
  fields: Validation["requestFields"]
  lang: "en" | "ms"
  onFresh: (r: DraftRecord) => void
}) {
  const ms = lang === "ms"
  const [preview, setPreview] = useState<{
    formUrl: string
    expiresAt: string
    messages: Record<"en" | "ms", string | null>
  }>(),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState<"error" | "copied" | "manual">()
  const history = useResource("requests", RequestHistory)
  const pending = history.data?.find(
    (h) => h.draftId === record.id && h.state === "pending",
  )
  const expiry = preview?.expiresAt ?? pending?.expiresAt,
    reloadHistory = history.retry
  useEffect(() => {
    if (!expiry) return
    const timer = setTimeout(
      () => {
        setPreview(undefined)
        setNote(undefined)
        reloadHistory()
      },
      Math.max(0, Date.parse(expiry) - Date.now()) + 50,
    )
    return () => clearTimeout(timer)
  }, [expiry, reloadHistory])
  useEffect(() => {
    if (!pending && !preview) return
    const ac = new AbortController()
    const refresh = async () => {
      try {
        const next = await api(
          "drafts/" + record.id,
          DraftRecord,
          "GET",
          undefined,
          ac.signal,
        )
        if (!ac.signal.aborted && next.revision > record.revision) onFresh(next)
      } catch {}
    }
    const interval = setInterval(() => void refresh(), 2500)
    window.addEventListener("focus", refresh)
    return () => {
      ac.abort()
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
    }
  }, [pending, preview, record.id, record.revision, onFresh])
  async function generate() {
    setBusy(true)
    setNote(undefined)
    try {
      const result = await api(
        "drafts/" + record.id + "/buyer-request",
        RequestResult,
        "POST",
        { revision: record.revision, lang },
      )
      // Freeze both texts against the revision used to issue this link.
      const other = buyerMessage(
        record, result.fields, result.formUrl, ms ? "en" : "ms",
      )
      setPreview({
        formUrl: result.formUrl,
        expiresAt: result.expiresAt,
        messages: ms
          ? { ms: result.message, en: other }
          : { en: result.message, ms: other },
      })
      history.retry()
    } catch {
      setNote("error")
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    if (!preview) return
    try {
      await navigator.clipboard.writeText(preview.formUrl)
      setNote("copied")
    } catch {
      setNote("manual")
    }
  }
  async function revoke() {
    if (!pending) return
    setBusy(true)
    setNote(undefined)
    try {
      await api(
        "drafts/" + record.id + "/buyer-request",
        RevokeResult,
        "DELETE",
        { revision: record.revision, requestId: pending.requestId },
      )
      setPreview(undefined)
      history.retry()
    } catch {
      setNote("error")
    } finally {
      setBusy(false)
    }
  }
  const message = preview?.messages[lang]
  return (
    <section className="buyer-request">
      <h3>
        {ms ? "Permintaan maklumat pembeli" : "Buyer information request"}
      </h3>
      <p>
        {ms ? "Maklumat yang diminta" : "Requested details"} ·{" "}
        {fields.map((f) => (f === "buyer.tin" ? "TIN" : "BRN")).join(" + ")}
      </p>
      <button
        className={preview ? "replace-buyer-link" : "primary"}
        type="button"
        disabled={busy}
        onClick={generate}
      >
        {pending || preview
          ? ms
            ? "Gantikan pautan"
            : "Replace link"
          : ms
            ? "Minta maklumat"
            : "Ask buyer"}
      </button>
      {(pending || preview) && (
        <small>
          {ms
            ? "Pautan baharu membatalkan pautan lama."
            : "Replacing the link closes the previous one."}
        </small>
      )}
      {pending && (
        <button type="button" onClick={revoke} disabled={busy}>
          {ms ? "Batalkan pautan" : "Revoke link"}
        </button>
      )}
      {preview && (
        <>
          <label className="capture-input">
            {ms ? "Pautan pembeli" : "Buyer link"}
            <input
              readOnly
              value={preview.formUrl}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <p className="buyer-preview">{message ?? (ms ? "Salin pautan untuk berkongsi." : "Copy the link to share.")}</p>
          <p>
            {ms ? "Tamat" : "Expires"} ·{" "}
            {new Date(preview.expiresAt).toLocaleTimeString(
              ms ? "ms-MY" : "en-MY",
              { timeZone: "Asia/Kuala_Lumpur", timeStyle: "short" },
            )}{" "}
            MYT
          </p>
          <div className="buyer-link-actions">
            <button type="button" onClick={copy}>
              {ms ? "Salin pautan" : "Copy link"}
            </button>
            {message && typeof navigator !== "undefined" &&
              typeof navigator.share === "function" && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.share({ text: message })
                    } catch (e) {
                      if (!(e instanceof Error && e.name === "AbortError"))
                        setNote("manual")
                    }
                  }}
                >
                  {ms ? "Kongsi mesej" : "Share message"}
                </button>
              )}
          </div>
          <small>
            {ms
              ? "Tiada mesej dihantar secara automatik."
              : "No message is sent automatically."}
          </small>
        </>
      )}
      {note && (
        <p role="status">
          {note === "copied"
            ? ms
              ? "Pautan disalin."
              : "Link copied."
            : note === "manual"
              ? ms
                ? "Pilih dan salin pautan di atas."
                : "Select and copy the link above."
              : ms
                ? "Gagal mengemas kini pautan. Muat semula draf."
                : "Could not update the link. Reload the draft."}
        </p>
      )}
    </section>
  )
}
