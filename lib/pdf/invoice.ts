import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { DraftRecord, SellerProfile, type OrderDraft } from "../schemas"
import { AppError } from "../errors"
import { lineSen, formatRM } from "../money"
import taxes from "@/prep-data/tax-types.json"
import {
  HEIGHT as H,
  WIDTH as W,
  ink,
  teal,
  muted,
  mint,
  paper,
  orange,
  type Draw,
} from "./types"

type Lang = "en" | "ms"
const margin = 36,
  right = W - margin,
  end = H - 88
const white = "#FFFFFF",
  stroke = "#CADAD5"
const money = (v?: number) => (v === undefined ? "—" : formatRM(v))
const date = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ms-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso)) + " MYT"
function net(l: OrderDraft["lines"][number]) {
  if (l.qty === undefined || l.unitPrice === undefined) return undefined
  try {
    return lineSen(l.qty, l.unitPrice, l.discount)
  } catch {
    return undefined
  }
}
const bmTax: Record<string, string> = {
  "01": "Cukai jualan",
  "02": "Cukai perkhidmatan",
  "03": "Cukai pelancongan",
  "04": "Cukai barangan bernilai tinggi",
  "05": "Cukai jualan barangan bernilai rendah",
  "06": "Tidak berkenaan",
  E: "Pengecualian cukai (jika berkenaan)",
}
export async function invoicePDF(
  record: DraftRecord,
  liveSeller: SellerProfile,
  lang: Lang,
) {
  const r = DraftRecord.parse(record),
    snap = r.snapshot
  if (r.status !== "draft" && !snap)
    throw new AppError(409, "NO_SNAPSHOT", "The frozen invoice is unavailable.")
  const d = snap?.draft ?? r.draft,
    s = SellerProfile.parse(snap?.seller ?? liveSeller),
    ref = snap?.invoiceNo ?? r.invoiceNo
  const t = (en: string, ms: string) => (lang === "ms" ? ms : en)
  const status = {
    draft: t("DRAFT", "DRAFT / DRAF"),
    submitted: t("Submitted · pending", "Dihantar · menunggu"),
    valid: t("Mock valid", "Sah dalam simulasi"),
    invalid: t("Mock invalid", "Tidak sah dalam simulasi"),
    cancelled: t("Cancelled", "Dibatalkan"),
  }[r.status]
  const doc = await PDFDocument.create({ updateMetadata: false }),
    regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const logo = await doc.embedPng(
    await readFile(join(process.cwd(), "public", "brand", "icon-192.png")),
  )
  doc.setTitle("InvoisKaki · " + ref + " · DEMO")
  doc.setAuthor(s.name)
  doc.setProducer("InvoisKaki")
  doc.setCreationDate(new Date(snap?.submittedAt ?? r.createdAt))
  doc.setModificationDate(new Date(r.updatedAt))
  const pages: Draw[][] = []
  let p: Draw[] = [],
    y = 0
  function measure(str: string, size: number, b = false) {
    try {
      return (b ? bold : regular).widthOfTextAtSize(str, size)
    } catch {
      throw new AppError(
        422,
        "PDF_GLYPH",
        "The PDF font cannot display part of the invoice text.",
      )
    }
  }
  function text(
    str: string,
    x: number,
    baseline: number,
    size = 10,
    b = false,
    color = ink,
  ) {
    p.push({
      kind: "text",
      s: str,
      x,
      y: baseline,
      size,
      bold: b,
      color,
      width: measure(str, size, b),
    })
  }
  function rect(x: number, top: number, w: number, h: number, color: string) {
    p.push({ kind: "rect", x, y: top, w, h, color })
  }
  function wrap(input: string, width: number, size: number, b = false) {
    const chunks: string[] = []
    for (const paragraph of input.normalize("NFC").split(/\r\n|\n|\r/)) {
      let line = ""
      for (const word of paragraph.trim().split(/\s+/)) {
        if (!word) continue
        if (line && measure(line + " " + word, size, b) <= width) {
          line += " " + word
          continue
        }
        if (line) {
          chunks.push(line)
          line = ""
        }
        if (measure(word, size, b) <= width) {
          line = word
          continue
        }
        for (const ch of word) {
          if (line && measure(line + ch, size, b) > width) {
            chunks.push(line)
            line = ""
          }
          line += ch
        }
      }
      chunks.push(line)
    }
    return chunks
  }
  function page() {
    p = []
    pages.push(p)
    rect(0, 0, W, 75, ink)
    p.push({ kind: "logo", x: margin, y: 19, size: 36 })
    text("InvoisKaki", margin + 46, 36, 17, true, white)
    text(
      t("Seller workspace", "Ruang penjual"),
      margin + 46,
      52,
      9,
      false,
      mint,
    )
    const label = "DEMO · No filing",
      lw = measure(label, 10, true) + 24
    rect(right - lw, 23, lw, 24, orange)
    text(label, right - lw + 12, 39, 10, true, ink)
    text(ref, margin, 100, 15, true)
    text(status, right - measure(status, 11, true), 100, 11, true, teal)
    rect(margin, 111, right - margin, 1, stroke)
    y = 131
  }
  function room(height: number) {
    if (y + height > end) page()
  }
  function section(label: string) {
    room(44)
    text(label, margin, y + 9, 10, true, teal)
    y += 23
  }
  page()
  const meta =
    t("Invoice", "Invois") +
    " 01   ·   UBL 2.1 / " +
    t("document", "dokumen") +
    " 1.0   ·   MYR"
  text(meta, margin, y, 10, true)
  y += 16
  text(
    t("Issued", "Dikeluarkan") + "  " + date(d.issueDate, lang),
    margin,
    y,
    9,
    false,
    muted,
  )
  y += 23
  const cols = (right - margin - 24) / 2
  type Entry = { s: string; b?: boolean }
  function partyLines(
    name: string | undefined,
    address: OrderDraft["buyer"]["address"],
    rows: (string | undefined)[],
  ): Entry[] {
    return [
      { s: name || "—", b: true },
      ...[
        address?.line1,
        address?.line2,
        [
          address?.postcode,
          address?.city,
          address?.state && t("State", "Negeri") + " " + address.state,
          address?.country,
        ]
          .filter(Boolean)
          .join(", "),
        ...rows,
      ]
        .filter((v): v is string => !!v)
        .map((s) => ({ s })),
    ]
  }
  const tag = (label: string, v?: string) => (v ? label + "  " + v : undefined)
  const left = partyLines(s.name, s.address, [
    tag("TIN", s.tin),
    tag("BRN", s.brn),
    tag("SST", s.sstNo),
    tag("MSIC", s.msic + " · " + s.msicDescription),
    s.phone,
    s.email,
  ])
  const buyer = d.buyer
  const other = partyLines(buyer.name, buyer.address, [
    tag("TIN", buyer.tin),
    tag("BRN", buyer.brn),
    tag(t("ID", "No. pengenalan"), buyer.idNo),
    buyer.phone,
    buyer.email,
  ])
  const flatten = (entries: Entry[]) =>
    entries.flatMap((e) =>
      wrap(e.s, cols, e.b ? 12 : 9, e.b).map((s) => ({ ...e, s })),
    )
  const a = flatten(left),
    b = flatten(other)
  function partyHeads() {
    text(t("SUPPLIER", "PEMBEKAL"), margin, y, 9, true, teal)
    text(t("BILL TO", "PEMBELI"), margin + cols + 24, y, 9, true, teal)
    y += 17
  }
  partyHeads()
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (y + 14 > end) {
      page()
      partyHeads()
    }
    for (const [v, x] of [
      [a[i], margin],
      [b[i], margin + cols + 24],
    ] as const)
      if (v) text(v.s, x, y, v.b ? 12 : 9, !!v.b)
    y += 14
  }
  y += 15
  const xs = [margin + 8, 299, 380, 464],
    widths = [247, 71, 76, right - 472]
  function lineHead() {
    rect(margin, y - 5, right - margin, 22, ink)
    ;[
      t("Item / classification", "Butiran / pengelasan"),
      t("Qty / unit", "Kuantiti / unit"),
      t("Unit price", "Harga unit"),
      t("Line total", "Jumlah"),
    ].forEach((s, i) => text(s, xs[i], y + 9, 9, true, white))
    y += 30
  }
  room(53)
  lineHead()
  for (const [i, l] of d.lines.entries()) {
    const code = l.taxType,
      cl = l.classification
    const values = [
      wrap(i + 1 + ". " + (l.description || "—"), widths[0], 10, true),
      wrap([l.qty ?? "—", l.unit].filter(Boolean).join(" "), widths[1], 9),
      wrap(money(l.unitPrice), widths[2], 9),
      wrap(money(net(l)), widths[3], 9, true),
    ]
    const descRows = values[0].length
    values[0].push(
      ...wrap(
        [
          t("Class", "Kelas") + " " + (cl || "—"),
          t("Tax", "Cukai") + " " + (code || "—"),
          ...(l.discount !== undefined
            ? [t("Discount", "Diskaun") + " " + money(l.discount)]
            : []),
        ].join("   ·   "),
        widths[0],
        8,
      ),
    )
    const count = Math.max(...values.map((c) => c.length))
    if (y + Math.min(count * 13 + 12, 130) > end) {
      page()
      lineHead()
    }
    for (let k = 0; k < count; k++) {
      if (y + 14 > end) {
        page()
        lineHead()
      }
      values.forEach((v, j) => {
        if (v[k] !== undefined) {
          const detail = j === 0 && k >= descRows
          text(
            v[k],
            xs[j],
            y,
            j === 0 ? (detail ? 8 : 10) : 9,
            j === 3 || (j === 0 && !detail),
            detail ? muted : ink,
          )
        }
      })
      y += 13
    }
    rect(margin, y - 5, right - margin, 0.6, stroke)
    y += 8
  }
  if (!d.lines.length) {
    text(t("No saved lines", "Tiada butiran tersimpan"), margin + 8, y, 10)
    y += 22
  }
  y += 8
  const groups = new Map<string, (number | undefined)[]>()
  for (const l of d.lines) {
    const code = l.taxType || "—"
    groups.set(code, [...(groups.get(code) ?? []), net(l)])
  }
  section(t("TAX SUMMARY", "RINGKASAN CUKAI"))
  for (const [code, vals] of groups) {
    const label =
      (lang === "ms"
        ? bmTax[code]
        : taxes.find((row) => row.code === code)?.description) ??
      t("Unspecified", "Tidak ditentukan")
    const base = vals.every((v): v is number => v !== undefined)
      ? vals.reduce((x, v) => x + BigInt(v), 0n)
      : undefined
    const groupTax =
      groups.size === 1
        ? d.totals.tax
        : code === "06" && d.totals.tax === 0
          ? 0
          : undefined
    const txt =
      code +
      " · " +
      label +
      "    |    " +
      t("Line base", "Asas butiran") +
      " " +
      money(
        base !== undefined && base <= BigInt(Number.MAX_SAFE_INTEGER)
          ? Number(base)
          : undefined,
      ) +
      "    |    " +
      t("Rate", "Kadar") +
      " " +
      (code === "06"
        ? t("N/A", "T/B")
        : t("not supplied", "tidak dinyatakan")) +
      "    |    " +
      t("Tax", "Cukai") +
      " " +
      money(groupTax)
    for (const ln of wrap(txt, right - margin, 9)) {
      room(15)
      text(ln, margin, y, 9, false, muted)
      y += 15
    }
  }
  room(100)
  y += 4
  const totals = [
    [t("Before tax", "Sebelum cukai"), d.totals.subtotal],
    [t("Tax amount", "Jumlah cukai"), d.totals.tax],
    [t("Including tax", "Termasuk cukai"), d.totals.total],
    [t("Payable", "Perlu dibayar"), d.totals.total],
  ] as const
  for (const [i, [label, v]] of totals.entries()) {
    const last = i === 3
    rect(270, y - 10, right - 270, last ? 27 : 18, last ? mint : paper)
    text(label, 282, y + 3, last ? 12 : 9, last)
    const str = money(v),
      sz = last ? 13 : 9
    text(str, right - 10 - measure(str, sz, last), y + 3, sz, last)
    y += last ? 28 : 18
  }
  if (snap?.mockReason) {
    section(t("SIMULATOR REASON", "SEBAB SIMULATOR"))
    for (const ln of wrap(snap.mockReason, right - margin, 9)) {
      room(14)
      text(ln, margin, y, 9)
      y += 14
    }
  }
  for (let n = 0; n < pages.length; n++) {
    p = pages[n]
    rect(margin, H - 69, right - margin, 1, stroke)
    text(
      t("Simulation", "Simulasi") +
        " · " +
        status +
        (snap?.uuid ? "   /   " + snap.uuid : ""),
      margin,
      H - 51,
      9,
      true,
    )
    text(
      snap?.validatedAt
        ? t("Checked", "Disemak") + "  " + date(snap.validatedAt, lang)
        : t(
            "Demo document. No official filing.",
            "Dokumen demo. Tiada penghantaran rasmi.",
          ),
      margin,
      H - 36,
      8,
      false,
      muted,
    )
    const num = n + 1 + " / " + pages.length
    text(num, right - measure(num, 9, true), H - 36, 9, true)
  }
  const col = (h: string) =>
    rgb(
      parseInt(h.slice(1, 3), 16) / 255,
      parseInt(h.slice(3, 5), 16) / 255,
      parseInt(h.slice(5, 7), 16) / 255,
    )
  for (const commands of pages) {
    const sheet = doc.addPage([W, H])
    for (const op of commands) {
      if (op.kind === "rect")
        sheet.drawRectangle({
          x: op.x,
          y: H - op.y - op.h,
          width: op.w,
          height: op.h,
          color: col(op.color),
        })
      else if (op.kind === "logo")
        sheet.drawImage(logo, {
          x: op.x,
          y: H - op.y - op.size,
          width: op.size,
          height: op.size,
        })
      else
        sheet.drawText(op.s, {
          x: op.x,
          y: H - op.y,
          size: op.size,
          font: op.bold ? bold : regular,
          color: col(op.color),
        })
    }
  }
  return {
    bytes: await doc.save(),
    pages,
    filename: ref + "-" + r.status + "-" + lang + "-demo.pdf",
  }
}
