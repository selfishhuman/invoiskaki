"use client"
import Link from "next/link"
import { Attempts, DraftRecord } from "@/lib/schemas"
import { useResource } from "./client"
import { LoadState, useShell } from "./shell"
import { PdfPreview } from "./pdf-preview"
import { formatRM } from "@/lib/money"

export function reasonHint(reason: string | undefined, bm: boolean) {
  const t = (en: string, ms: string) => (bm ? ms : en)
  switch (reason) {
    case "PARTY_IDENTITY":
      return t(
        "Check the supplier and buyer identifiers against their source, including any optional ID entered.",
        "Semak pengenalan pembekal dan pembeli dengan sumber asal, termasuk nombor pengenalan pilihan.",
      )
    case "UBL_STRUCTURE":
      return t(
        "Check the required invoice fields and supplier details, including the five-digit MSIC.",
        "Semak medan wajib invois dan butiran pembekal, termasuk MSIC lima digit.",
      )
    case "ISSUE_TIME":
      return t(
        "Review the saved issue time before retrying.",
        "Semak masa invois yang disimpan sebelum mencuba semula.",
      )
    case "LINE_TOTAL":
    case "INVOICE_TOTAL":
      return t(
        "Check the quantities, prices, discounts and saved totals.",
        "Semak kuantiti, harga, diskaun dan jumlah tersimpan.",
      )
    default:
      return t(
        "Review the simulator reason and the original invoice before making a correction.",
        "Semak sebab simulator dan invois asal sebelum membuat pembetulan.",
      )
  }
}
const when = (s: string, bm: boolean) =>
  new Date(s).toLocaleString(bm ? "ms-MY" : "en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
  }) + " MYT"
export function AttemptTrail({ record }: { record: DraftRecord }) {
  const { bm } = useShell(),
    r = useResource(
      "drafts/" + record.id + "/attempts",
      Attempts,
      record.retryOf,
    )
  return (
    <section className="card">
      <h2>{bm ? "Sejarah penolakan" : "Rejection history"}</h2>
      {r.data ? (
        <ul>
          {r.data.map((a) => (
            <li key={a.revision}>
              <Link href={"/review/" + record.id + "?attempt=" + a.revision}>
                {bm ? "Lihat keputusan asal" : "View original result"} ·{" "}
                {bm ? "Semakan" : "Revision"} {a.revision}
              </Link>
              <small>
                {a.reason} · {when(a.validatedAt ?? a.submittedAt, bm)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <LoadState {...r} />
      )}
      {record.status === "draft" && (
        <p>
          {bm
            ? "Edit butiran invois, kemudian hantar semula apabila sedia. Keputusan terdahulu kekal disimpan."
            : "Edit the invoice details, then retry when ready. Earlier results remain saved."}
        </p>
      )}
    </section>
  )
}
export function ArchivedAttempt({
  id,
  revision,
}: {
  id: string
  revision: string
}) {
  const { bm } = useShell(),
    r = useResource(
      "drafts/" +
        encodeURIComponent(id) +
        "/attempts/" +
        encodeURIComponent(revision),
      DraftRecord,
    )
  const rec = r.data,
    s = rec?.snapshot,
    t = (en: string, ms: string) => (bm ? ms : en)
  return (
    <section className="detail">
      <Link href={"/review/" + id}>
        {t("Back to current invoice", "Kembali ke invois semasa")}
      </Link>
      <h1>{t("Original rejected result", "Keputusan penolakan asal")}</h1>
      {rec && s ? (
        <div className="card">
          <h2>
            {rec.invoiceNo} · {t("Revision", "Semakan")} {rec.revision}
          </h2>
          <p>
            {s.uuid
              ? t("Mock invalid", "Tidak sah dalam simulasi")
              : t(
                  "Simulator rejected at receipt",
                  "Ditolak semasa penerimaan simulator",
                )}
          </p>
          <p>
            {s.mockReason} · {reasonHint(s.mockReason, bm)}
          </p>
          <p>
            {t("Submitted", "Dihantar")} · {when(s.submittedAt, bm)}
          </p>
          {s.validatedAt && (
            <p>
              {t("Checked at", "Disemak pada")} · {when(s.validatedAt, bm)}
            </p>
          )}
          {s.submissionUID && (
            <p>
              {t("Submission reference", "Rujukan penghantaran")} ·{" "}
              {s.submissionUID}
            </p>
          )}
          {s.uuid && (
            <p>
              {t("Simulator reference", "Rujukan simulasi")} · {s.uuid}
            </p>
          )}
          <p>
            {s.seller.name} · {s.draft.buyer.name} ·{" "}
            {formatRM(s.draft.totals.total)}
          </p>
          <PdfPreview
            id={id}
            attempt={rec.revision}
            bm={bm}
            valid={false}
            disabled={false}
          />
        </div>
      ) : (
        <LoadState {...r} />
      )}
    </section>
  )
}
