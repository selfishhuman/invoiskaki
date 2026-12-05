"use client"
import { useEffect, useRef, useState } from "react"
import { HEIGHT, WIDTH, Preview, type Draw } from "@/lib/pdf/types"
import { api } from "./client"
import type { z } from "zod"

function Sheet({
  ops,
  index,
  label,
}: {
  ops: Draw[]
  index: number
  label: string
}) {
  return (
    <svg
      className="pdf-sheet"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={label + " " + (index + 1)}
    >
      <rect width={WIDTH} height={HEIGHT} fill="white" />
      {ops.map((op, k) =>
        op.kind === "rect" ? (
          <rect
            key={k}
            x={op.x}
            y={op.y}
            width={op.w}
            height={op.h}
            fill={op.color}
          />
        ) : op.kind === "logo" ? (
          <image
            key={k}
            href="/brand/icon-192.png"
            x={op.x}
            y={op.y}
            width={op.size}
            height={op.size}
          />
        ) : (
          <text
            key={k}
            x={op.x}
            y={op.y}
            fill={op.color}
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize={op.size}
            fontWeight={op.bold ? 700 : 400}
            textLength={op.width || undefined}
            lengthAdjust="spacingAndGlyphs"
          >
            {op.s}
          </text>
        ),
      )}
    </svg>
  )
}
export function PdfPreview({
  id,
  bm,
  disabled,
  valid,
  attempt,
  compact = false,
}: {
  id: string
  bm: boolean
  disabled: boolean
  valid: boolean
  attempt?: number
  compact?: boolean
}) {
  const dlg = useRef<HTMLDialogElement>(null),
    [open, setOpen] = useState(false),
    [retry, setRetry] = useState(0)
  const [data, setData] = useState<{
      preview: z.infer<typeof Preview>
      file: File
      url: string
    }>(),
    [error, setError] = useState(""),
    [fallback, setFallback] = useState(false)
  const t = (en: string, ms: string) => (bm ? ms : en)
  useEffect(() => {
    if (!open) return
    const dialog = dlg.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [open])
  useEffect(() => {
    if (!open) return
    const ac = new AbortController()
    let url: string | undefined
    setData(undefined)
    setError("")
    setFallback(false)
    api(
      "drafts/" +
        id +
        "/pdf?lang=" +
        (bm ? "ms" : "en") +
        "&view=preview" +
        (attempt === undefined ? "" : "&attempt=" + attempt),
      Preview,
      "GET",
      undefined,
      ac.signal,
    )
      .then((preview) => {
        if (ac.signal.aborted) return
        const bytes = Uint8Array.from(atob(preview.base64), (c) =>
            c.charCodeAt(0),
          ),
          file = new File([bytes], preview.filename, {
            type: "application/pdf",
          })
        url = URL.createObjectURL(file)
        setData({ preview, file, url })
      })
      .catch((e) => {
        if (!ac.signal.aborted)
          setError(e instanceof Error ? e.message : "PDF_ERROR")
      })
    return () => {
      ac.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [open, id, bm, retry, attempt])
  function close() {
    setOpen(false)
    setData(undefined)
  }
  async function share() {
    if (!data) return
    try {
      if (!navigator.canShare?.({ files: [data.file] })) {
        setFallback(true)
        return
      }
      await navigator.share({
        files: [data.file],
        title: data.preview.filename,
      })
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setFallback(true)
    }
  }
  return (
    <>
      <button
        type="button"
        className={compact ? "secondary pdf-trigger" : valid ? "primary" : "secondary"}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {valid
          ? t("Share demo PDF", "Kongsi PDF demo")
          : t("Preview saved PDF", "Pratonton PDF tersimpan")}
      </button>
      {open && (
        <dialog
          className="pdf-dialog"
          ref={dlg}
          aria-labelledby="pdf-heading"
          onCancel={close}
        >
          <div className="pdf-tools">
            <button autoFocus onClick={close}>
              {t("Back", "Kembali")}
            </button>
            <strong id="pdf-heading">
              {t("Invoice preview", "Pratonton invois")}
            </strong>
            <button
              onClick={share}
              disabled={!data}
              aria-label={t("Share invoice file", "Kongsi fail invois")}
            >
              <span aria-hidden="true">↥</span>
            </button>
          </div>
          {data ? (
            <>
              <div className="pdf-actions">
                <button onClick={share}>{t("Share PDF", "Kongsi PDF")}</button>
                <a href={data.url} download={data.preview.filename}>
                  {t("Download PDF", "Muat turun PDF")}
                </a>
              </div>
              {fallback && (
                <p role="status">
                  {t(
                    "File sharing is unavailable here. Download the PDF to share it.",
                    "Perkongsian fail tidak tersedia. Muat turun PDF untuk berkongsi.",
                  )}
                </p>
              )}
              <button type="button" className="pdf-close" onClick={close}>{t("Close", "Tutup")}</button>
              <div className="pdf-scroll">
                {data.preview.pages.map((ops, i) => (
                  <Sheet
                    key={i}
                    ops={ops}
                    index={i}
                    label={t("Invoice page", "Halaman invois")}
                  />
                ))}
              </div>
            </>
          ) : (
            <p role="status">
              {error
                ? error === "PDF_GLYPH"
                  ? t(
                      "The PDF font cannot display part of this invoice.",
                      "Fon PDF tidak dapat memaparkan sebahagian teks invois ini.",
                    )
                  : t("Could not load this PDF.", "PDF gagal dimuatkan.")
                : t("Preparing your PDF…", "Menyediakan PDF…")}{" "}
              {error && (
                <button onClick={() => setRetry((x) => x + 1)}>
                  {t("Retry", "Cuba lagi")}
                </button>
              )}
            </p>
          )}
        </dialog>
      )}
    </>
  )
}
