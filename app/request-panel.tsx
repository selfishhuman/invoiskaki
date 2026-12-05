"use client"
import { useEffect, useState } from "react"
import {
  DraftRecord,
  RequestResult,
  RequestHistory,
  type Validation,
} from "@/lib/schemas"
import { api, useResource } from "./client"

export function RequestPanel({
  record,
  fields,
  lang,
  onFresh,
  enabled,
}: {
  record: DraftRecord
  fields: Validation["requestFields"]
  lang: "en" | "ms"
  onFresh: (r: DraftRecord) => void
  enabled: boolean
}) {
  const ms = lang === "ms"
  const [preview, setPreview] = useState<{
    formUrl: string
    expiresAt: string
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
      setPreview({
        formUrl: result.formUrl,
        expiresAt: result.expiresAt,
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
  const names = fields.map(f => f === "buyer.tin" ? "TIN" : "BRN").join(ms ? " dan " : " and ")
  return (
    <details className="buyer-request">
      <summary>
        <span>{ms ? "Minta maklumat pembeli" : "Request buyer details"}</span>
        <span className="request-show">{ms ? "Tunjuk" : "Show"}</span>
        <span className="request-hide">{ms ? "Sembunyi" : "Hide"}</span>
      </summary>
      <p>{ms ? "Maklumat yang diminta" : "Requested details"} · {names}</p>
      {!preview && (
        <>
          {pending && <p>{ms
            ? "Pautan sebelum ini masih aktif. Pautan baharu akan menggantikannya."
            : "An earlier link is still active. Generating a new link will replace it."}</p>}
          <button className="primary" type="button" disabled={busy || !enabled || !history.data}
            onClick={generate}>{ms ? "Jana pautan" : "Generate link"}</button>
        </>
      )}
      {history.error && <button type="button" onClick={history.retry}>
        {ms ? "Muat semula status permintaan" : "Reload request status"}
      </button>}
      {preview && (
        <div className="capture-input buyer-link-field">
          <div className="buyer-link-heading">
            <label htmlFor="buyer-link-url">{ms ? "Pautan pembeli" : "Buyer link"}</label>
            <button className="replace-buyer-link" type="button" disabled={busy || !enabled}
              title={ms ? "Pautan lama akan ditutup." : "Closes the previous link."}
              onClick={generate}>
              {ms ? "Gantikan pautan" : "Replace link"}
            </button>
          </div>
          <input id="buyer-link-url" readOnly value={preview.formUrl}
            onFocus={(e) => e.target.select()} />
          <small>{ms ? "Pautan tamat pada" : "Link expires at"}{" "}
            {new Date(preview.expiresAt).toLocaleTimeString(ms ? "ms-MY" : "en-MY", {
              timeZone: "Asia/Kuala_Lumpur", timeStyle: "short",
            })} MYT
          </small>
        </div>
      )}
      {preview && (
          <div className="buyer-link-actions">
            <button type="button" onClick={copy}>
              {ms ? "Salin pautan" : "Copy link"}
            </button>
            {typeof navigator !== "undefined" &&
              typeof navigator.share === "function" && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.share({ url: preview.formUrl })
                    } catch (e) {
                      if (!(e instanceof Error && e.name === "AbortError"))
                        setNote("manual")
                    }
                  }}
                >
                  {ms ? "Kongsi pautan" : "Share link"}
                </button>
              )}
          </div>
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
    </details>
  )
}
