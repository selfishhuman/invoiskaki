"use client"
import { useShell, Profile, LanguagePicker } from "../shell"
import { useResource } from "../client"
import Link from "next/link"
import { RequestHistory } from "@/lib/schemas"
export default function Menu() {
  const { bm } = useShell(),
    r = useResource("requests", RequestHistory)
  return (
    <>
      <h1 className="wordmark">Invois<span>Kaki</span></h1>
      <p>{bm ? "Tetapan dan aliran kerja" : "App settings and workflows"}</p>
      <div className="menu-panels">
        <Link href="/consolidation" className="workflow amber"><span><strong>{bm ? "Senarai penyatuan" : "Consolidation Queue"}</strong><small>{bm ? "Jualan bulanan yang layak" : "Eligible monthly sales"}</small></span><span aria-hidden="true">›</span></Link>
        <a href="#buyer-requests" className="workflow green"><strong>{bm ? "Pautan TIN pembeli" : "TIN Request Links"}</strong><span aria-hidden="true">›</span></a>
        <div className="workflow cache-setting">
          <span><strong>{bm ? "Mod cache demo" : "Demo Cache Mode"}</strong><small>{bm ? "Gunakan contoh tempatan luar talian" : "Use offline sample fixtures"}</small></span>
          <span className="cache-state">{bm ? "Aktif" : "On"}</span>
        </div>
        <div className="workflow language-setting">
          <span><strong>{bm ? "Bahasa" : "Language"}</strong><small>{bm ? "Bahasa paparan aplikasi" : "App display language"}</small></span>
          <LanguagePicker />
        </div>
        <section className="card guide" id="seller-settings">
          <h2>{bm ? "Tetapan demo" : "Demo settings"}</h2>
          <Profile />
        </section>
        <section className="card guide" id="buyer-requests">
          <h2>{bm ? "Permintaan pembeli" : "Buyer requests"}</h2>
          <p role="status">
            {r.error === "NOT_IMPLEMENTED"
              ? bm
                ? "Belum tersedia dalam demo ini."
                : "Unavailable in this demo."
              : r.error
                ? bm
                  ? "Gagal memuatkan permintaan."
                  : "Could not load requests."
                : r.data
                  ? String(r.data.length) + (bm ? " permintaan" : " requests")
                  : bm
                    ? "Memuatkan…"
                    : "Loading…"}
          </p>
          {r.error && r.error !== "NOT_IMPLEMENTED" && (
            <button onClick={r.retry}>{bm ? "Cuba lagi" : "Retry"}</button>
          )}
          {r.data?.map((item, index) => (
            <div className="row" key={item.draftId + index}>
              <Link href={"/review/" + item.draftId}>{item.invoiceNo}</Link>
              <span>
                {bm
                  ? {
                      pending: "Menunggu",
                      completed: "Selesai",
                      revoked: "Dibatalkan",
                      expired: "Tamat tempoh",
                    }[item.state]
                  : item.state}{" "}
                ·{" "}
                {item.fields
                  .map((f) => (f === "buyer.tin" ? "TIN" : "BRN"))
                  .join(" + ")}
              </span>
            </div>
          ))}
        </section>
        <aside className="card">
          <h2>{bm ? "Pasang InvoisKaki" : "Install InvoisKaki"}</h2>
          <p>
            {bm
              ? "Pada localhost atau HTTPS, gunakan pilihan pemasangan pelayar atau Tambah ke Skrin Utama jika disokong. Pelayan tempatan perlu berjalan."
              : "On localhost or HTTPS, use your browser’s install option or Add to Home Screen where supported. Keep the local server running."}
          </p>
        </aside>
      </div>
    </>
  )
}
