import { z } from "zod"
import { AppError } from "@/lib/errors"
import { formatRM } from "@/lib/money"
import { BuyerContext, BuyerReply } from "@/lib/schemas"
import { withStore } from "@/lib/store"

type Context = { params: Promise<{ token: string }> }
type Lang = "ms" | "en"
type Buyer = z.infer<typeof BuyerContext>
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  )
function language(req: Request): Lang {
  const value = new URL(req.url).searchParams.get("lang")
  return value === "ms" ||
    (!value && /^ms\b/i.test(req.headers.get("accept-language") ?? ""))
    ? "ms"
    : "en"
}
const style = `
*{box-sizing:border-box}body{margin:0;background:#f7faf7;color:#103a39;font:16px/1.55 system-ui,sans-serif}main{max-width:36rem;margin:auto;padding:1.25rem}header{display:flex;justify-content:space-between;align-items:center;gap:.6rem}.brand{font-size:1.25rem;font-weight:750}nav a{display:inline-flex;padding:.6rem;min-height:44px;color:#00695c}section{background:white;border:1px solid #c4d7d0;border-radius:16px;padding:clamp(1rem,4vw,2rem);margin-top:1rem}.badge{background:#ffdcad;border-radius:2rem;padding:.25rem .75rem;font-size:.85rem;font-weight:700}h1{line-height:1.2;font-size:1.7rem}strong{overflow-wrap:anywhere}dl{background:#f0f7f3;border-radius:8px;padding:.75rem 1rem}dt{font-size:.82rem}dd{margin:0 0 .4rem;font-weight:650}label{display:block;font-weight:600}input[type=text]{width:100%;min-height:46px;border:1px solid #628079;border-radius:8px;padding:.55rem;font:inherit}small{display:block;margin:.25rem 0 1.1rem;color:#425650}.consent{display:flex;align-items:center;gap:.65rem;min-height:48px;font-weight:400;margin:1rem 0}input[type=checkbox]{min-width:20px;height:20px;accent-color:#00695c}button{width:100%;min-height:46px;background:#00695c;color:white;border:0;border-radius:8px;font:inherit;font-weight:650}a:focus-visible,input:focus-visible,button:focus-visible{outline:3px solid #a35500;outline-offset:2px}[role=alert]{color:#8e291e}
:root{color-scheme:light dark;--bg:#f6f5ef;--panel:#fffefa;--ink:#242522;--muted:#545850;--line:#c6c8c0;--wash:#e4f1e7;--link:#195741;--action:#18523c}
@media(prefers-color-scheme:dark){:root{--bg:#171717;--panel:#232323;--ink:#f2f1ec;--muted:#bdbdb6;--line:#666861;--wash:#23372e;--link:#a1ddba;--action:#235b43}[role=alert]{color:#ffb9ad}}
body{min-height:100dvh;background:var(--bg);color:var(--ink);font-family:Inter,system-ui,sans-serif}main{padding-top:clamp(18px,5vw,60px)}section{background:var(--panel);border-color:var(--line);border-radius:14px}.brand,h1{font-family:Poppins,system-ui,sans-serif;letter-spacing:-.045em}h1{font-size:clamp(1.8rem,5vw,2.6rem)}nav a{color:var(--link)}small,dt{color:var(--muted)}dl{background:var(--bg);border-block:1px solid var(--line);border-radius:0}.badge{background:var(--wash);color:var(--link);font-size:.75rem}input[type=text]{background:var(--bg);color:var(--ink);border-color:var(--line)}button{background:var(--action);color:white}button:active{transform:scale(.97)}:focus-visible{outline-color:var(--link)!important}
:root { --focus:#1674ae; --valid:#216437; --invalid:#a32720 }
@media(prefers-color-scheme:dark){:root{--focus:#91cdff;--valid:#a1ddba;--invalid:#ffb9ad}}
input[type=text]:focus {
  outline:none;
  border:3px solid var(--focus);
  padding:calc(.55rem - 2px);
}
input[type=text]:valid { border-color:var(--valid); background:var(--wash) }
input[type=text]:invalid:not(:placeholder-shown) { border-color:var(--invalid) }
.field-ok, .field-error { display:none; font-weight:650 }
input:valid + small .field-ok { display:block; color:var(--valid) }
input:invalid:not(:placeholder-shown) + small .field-error { display:block; color:var(--invalid) }`
function page(lang: Lang, content: string, status = 200, toggle = true) {
  return new Response(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>InvoisKaki · ${lang === "ms" ? "Maklumat pembeli" : "Buyer details"}</title><style>${style}</style></head><body><main><header><span class="brand">InvoisKaki</span>${toggle ? '<nav aria-label="Language"><a lang="en" href="?lang=en">EN</a><a lang="ms" href="?lang=ms">BM</a></nav>' : ""}</header><section><span class="badge">${lang === "ms" ? "Demo · Tiada penghantaran rasmi" : "Demo · No filing"}</span>${content}</section></main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  )
}
function form(b: Buyer, lang: Lang, invalid = false) {
  const ms = lang === "ms"
  const fields = b.fields
    .map((f) => {
      const tin = f === "buyer.tin",
        id = tin ? "tin" : "brn"
      const hint = tin
        ? ms
          ? "1–2 huruf besar diikuti 6–14 digit."
          : "1–2 uppercase letters followed by 6–14 digits."
        : ms
          ? "Masukkan 12 digit."
          : "Enter 12 digits."
      return `<label for="${id}">${tin ? (ms ? "TIN syarikat" : "Company TIN") : ms ? "Nombor pendaftaran syarikat (BRN)" : "Business registration number (BRN)"}</label><input id="${id}" name="${f}" type="text" inputmode="${tin ? "text" : "numeric"}" maxlength="${tin ? 16 : 12}" pattern="${tin ? "[A-Z]{1,2}[0-9]{6,14}" : "[0-9]{12}"}" autocomplete="off" spellcheck="false" placeholder=" " required aria-describedby="${id}-hint"><small id="${id}-hint" aria-live="polite">${hint}<span class="field-ok">✓ ${ms ? "Format betul" : "Format looks right"}</span><span class="field-error">${ms ? "Semak format" : "Check the format"}</span></small>`
    })
    .join("")
  return page(
    lang,
    `<h1>${ms ? "Lengkapkan maklumat invois" : "Complete your invoice details"}</h1><p>${ms ? "Penjual meminta maklumat syarikat yang berikut untuk satu invois." : "The seller needs the following company details for one invoice."}</p><dl><dt>${ms ? "Penjual" : "Seller"}</dt><dd>${esc(b.sellerName)}</dd><dt>${ms ? "Invois" : "Invoice"}</dt><dd>${esc(b.invoiceNo)}</dd><dt>${ms ? "Jumlah" : "Total"}</dt><dd>${formatRM(b.total)}</dd></dl>${invalid ? `<p role="alert">${ms ? "Semak format medan dan persetujuan, kemudian cuba lagi." : "Check the requested fields and consent, then try again."}</p>` : ""}<form method="post">${fields}<label class="consent"><input name="consent" type="checkbox" value="yes" required>${ms ? "Saya bersetuju maklumat ini digunakan untuk invois ini sahaja." : "I agree to the use of these details for this invoice only."}</label><button>${ms ? "Hantar maklumat" : "Send details"}</button></form><small>${ms ? "Pautan sah selama 30 minit selepas dicipta dan hanya boleh digunakan sekali. Hubungi penjual untuk pautan baharu. Gunakan data demo sahaja." : "This link works once and expires 30 minutes after creation. Contact the seller for a new link. Use demo data only."}</small>`,
    invalid ? 422 : 200,
  )
}
function closed(lang: Lang, e: unknown) {
  const gone = e instanceof AppError && e.status === 410
  const ms = lang === "ms"
  return page(
    lang,
    `<h1>${gone ? (ms ? "Pautan tidak tersedia" : "Link unavailable") : ms ? "Borang tidak tersedia" : "Form unavailable"}</h1><p>${ms ? "Hubungi penjual untuk mendapatkan bantuan." : "Contact the seller for help."}</p>`,
    gone ? 410 : 503,
  )
}
export async function GET(req: Request, { params }: Context) {
  const { token } = await params,
    lang = language(req)
  try {
    return form(
      withStore((s) => s.buyerContext(token)),
      lang,
    )
  } catch (e) {
    return closed(lang, e)
  }
}
export async function POST(req: Request, { params }: Context) {
  const { token } = await params,
    lang = language(req)
  try {
    const current = withStore((s) => s.buyerContext(token))
    if (
      req.headers.get("content-type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
    )
      return form(current, lang, true)
    const data = new URLSearchParams(await req.text()),
      names = [...data.keys()]
    if (
      names.length !== new Set(names).size ||
      names.some((n) => n !== "consent" && !current.fields.some((f) => f === n))
    )
      return form(current, lang, true)
    const parsed = BuyerReply.safeParse({
      consent: data.get("consent") === "yes",
      values: Object.fromEntries([...data].filter(([k]) => k !== "consent")),
    })
    if (!parsed.success) return form(current, lang, true)
    try {
      withStore((s) => s.buyerReply(token, parsed.data))
    } catch (e) {
      if (e instanceof AppError && e.status === 422)
        return form(current, lang, true)
      throw e
    }
    return page(
      lang,
      `<h1>${lang === "ms" ? "Maklumat diterima" : "Details received"}</h1><p>${lang === "ms" ? "Penjual boleh menyemak semula invois. Anda boleh menutup halaman ini." : "The seller can now recheck the invoice. You can close this page."}</p>`,
      200,
      false,
    )
  } catch (e) {
    return closed(lang, e)
  }
}
