import type { OrderDraft } from "../schemas"
import { formatRM } from "../money"

type Pair = readonly [string, string]
const missing: Record<string, Pair> = {
  "buyer.type": ["Who placed the order? Choose Business or Individual so the demo can check which buyer details are needed.", "Siapa yang membuat pesanan? Pilih Syarikat atau Individu supaya demo dapat menentukan maklumat pembeli yang diperlukan."],
  "buyer.name": ["Whose name belongs on the invoice? Enter the name supplied by the buyer. If the order leaves it out, ask the buyer how it should appear.", "Invois ini atas nama siapa? Masukkan nama yang diberikan oleh pembeli. Jika tiada dalam pesanan, tanya pembeli nama yang patut tertera."],
  "totals.tax": ["Check the tax amount on the order or receipt. Enter RM0.00 only if you have confirmed that no tax was charged.", "Semak amaun cukai pada pesanan atau resit. Masukkan RM0.00 hanya jika anda sudah memastikan tiada cukai dikenakan."],
  "totals.total": ["Enter the final amount payable. Check it against the order or receipt before saving.", "Masukkan jumlah akhir yang perlu dibayar. Semak dengan pesanan atau resit sebelum menyimpan."],
  "totals.subtotal": ["Check the item amounts after discounts and enter the subtotal before tax.", "Semak amaun item selepas diskaun dan masukkan subjumlah sebelum cukai."],
  lines: ["Add the first item from the order so there is something to invoice.", "Tambah item pertama daripada pesanan supaya invois mempunyai butiran jualan."],
}
const lineFields: Record<string, { name: Pair; instruction: Pair }> = {
  description: { name: ["Item description", "Keterangan item"], instruction: ["Enter the item name as ordered.", "Masukkan nama item seperti dalam pesanan."] },
  qty: { name: ["Quantity", "Kuantiti"], instruction: ["Check how many units the buyer ordered and enter that quantity.", "Semak bilangan unit yang dipesan dan masukkan kuantiti itu."] },
  unit: { name: ["Unit of sale", "Unit jualan"], instruction: ["Was this sold by the piece, box or another unit? Enter the unit the seller used for this price.", "Adakah harga ini untuk sebiji, sekotak atau unit lain? Masukkan unit jualan yang digunakan oleh penjual."] },
  unitPrice: { name: ["Price per unit", "Harga seunit"], instruction: ["Enter the price for one unit from the order or receipt.", "Masukkan harga bagi satu unit berdasarkan pesanan atau resit."] },
  discount: { name: ["Line discount", "Diskaun item"], instruction: ["Check the discount for this item against the order.", "Semak diskaun item ini dengan pesanan."] },
  classification: { name: ["Classification", "Pengelasan"], instruction: ["Choose the listed classification that describes this item.", "Pilih kod pengelasan dalam senarai yang menerangkan item ini."] },
  taxType: { name: ["Tax type", "Jenis cukai"], instruction: ["Check the tax type for this item against the seller’s records.", "Semak jenis cukai bagi item ini dengan rekod penjual."] },
}
const names: Record<string, Pair> = {
  "buyer.type": ["Buyer type", "Jenis pembeli"], "buyer.name": ["Buyer name", "Nama pembeli"],
  "buyer.tin": ["Buyer TIN", "TIN pembeli"], "buyer.brn": ["Buyer registration number", "Nombor pendaftaran pembeli"],
  "buyer.idNo": ["Buyer ID", "ID pembeli"], "buyer.phone": ["Buyer phone number", "Nombor telefon pembeli"],
  "buyer.email": ["Buyer email", "E-mel pembeli"], "buyer.address": ["Billing address", "Alamat pengebilan"],
  "totals.total": ["Payable total", "Jumlah perlu dibayar"], "totals.tax": ["Tax amount", "Amaun cukai"],
  "totals.subtotal": ["Subtotal", "Subjumlah"], issueDate: ["Invoice date", "Tarikh invois"],
}
function line(field: string) {
  const m = /^lines\.(\d{1,3})\.(\w+)$/.exec(field)
  if (m && Object.hasOwn(lineFields, m[2])) return { n: Number(m[1]), key: m[2], ...lineFields[m[2]] }
}
export function fieldName(field: string): Pair {
  const l = line(field)
  if (l) return [`Item ${l.n + 1} · ${l.name[0]}`, `Item ${l.n + 1} · ${l.name[1]}`]
  return Object.hasOwn(names, field) ? names[field] : ["Order detail", "Butiran pesanan"]
}
export function missingInstruction(field: string): Pair | undefined {
  if (Object.hasOwn(missing, field)) return missing[field]
  const l = line(field)
  if (l) return [`Item ${l.n + 1}. ${l.instruction[0]}`, `Item ${l.n + 1}. ${l.instruction[1]}`]
}
// Only non-identifying order values are echoed on the seller screen. Never sent to the explanation service.
export function savedOrderValue(field: string, d: OrderDraft): string | undefined {
  if (field === "totals.total" || field === "totals.subtotal" || field === "totals.tax") {
    const v = field === "totals.total" ? d.totals.total : field === "totals.tax" ? d.totals.tax : d.totals.subtotal
    return v === undefined ? undefined : formatRM(v)
  }
  const l = line(field)
  if (!l) return
  const row = d.lines[l.n]
  if (!row) return
  if (l.key === "qty") return row.qty?.toString()
  if (l.key === "description") return row.description
  if (l.key === "unit") return row.unit
  if (l.key === "unitPrice" || l.key === "discount") {
    const v = row[l.key]
    return v === undefined ? undefined : formatRM(v)
  }
}
