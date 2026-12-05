"use client"
import { useShell, Profile } from "../shell"
import { useResource } from "../client"
import { useLive } from "../use-live"
import Link from "next/link"
import { RequestHistory } from "@/lib/schemas"
export default function Menu() {
  const { bm, language } = useShell(),
    r = useResource("requests", RequestHistory)
  const live = useLive()
  return (
    <>
      <div className="eyebrow">{bm ? "RUANG PENJUAL" : "SELLER WORKSPACE"}</div>
      <h1>Menu</h1>
      <div className="columns">
        <section className="card guide">
          <Link className="back" href="/consolidation">{bm ? "Senarai penyatuan" : "Consolidation queue"} →</Link>
          <h2>{bm ? "Tetapan demo" : "Demo settings"}</h2>
          <Profile />
          <label>
            {bm ? "Bahasa paparan" : "Display language"}{" "}
            <select
              value={bm ? "ms" : "en"}
              onChange={(e) => language(e.target.value === "ms" ? "ms" : "en")}
            >
              <option value="en">English</option>
              <option value="ms">Bahasa Melayu</option>
            </select>
          </label>
          <h2>{bm ? "Mod cache" : "Cache mode"}</h2>
          <p>
            {live
              ? bm
                ? "AI langsung aktif. Enam contoh masih tersedia di luar talian."
                : "Live AI is enabled. All six samples remain available offline."
              : bm
                ? "Aktif. Pelayan memadankan input dengan enam contoh asal. Tiada panggilan AI langsung."
                : "On. The server matches inputs against six original samples. Live AI calls are disabled."}
          </p>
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
              <Link
                className="request-history-link"
                href={"/review/" + item.draftId}
              >
                {item.invoiceNo}
              </Link>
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
