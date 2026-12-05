import { z } from "zod"
import { draftId, handle, json } from "@/lib/http"
import { AppError } from "@/lib/errors"
import { Language } from "@/lib/schemas"
import { invoicePDF } from "@/lib/pdf/invoice"
import { invoiceSeller } from "@/lib/mock/store"
import { withStore } from "@/lib/store"
export const runtime = "nodejs"
const options = z.strictObject({
  lang: Language.default("en"),
  attempt: z.coerce.number().int().positive().optional(),
  view: z.enum(["inline", "download", "preview"]).default("inline"),
})
export function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const id = draftId((await params).id),
      parsed = options.safeParse(
        Object.fromEntries(new URL(req.url).searchParams),
      )
    if (!parsed.success)
      throw new AppError(400, "PDF_OPTIONS", "Unsupported PDF options.")
    const { lang, view } = parsed.data
    const { record, seller } = withStore((s) => {
      const record =
        parsed.data.attempt === undefined
          ? s.get(id)
          : s.archived(id, parsed.data.attempt)
      return { record, seller: invoiceSeller(record, s.seller()) }
    })
    const { bytes, filename, pages } = await invoicePDF(record, seller, lang)
    if (view === "preview")
      return json({
        filename,
        pages,
        base64: Buffer.from(bytes).toString("base64"),
      })
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          (view === "download" ? "attachment" : "inline") +
          '; filename="' +
          filename +
          '"',
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      },
    })
  })
}
