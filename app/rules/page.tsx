"use client"

import { Profile, useShell } from "../shell"

export default function Rules() {
  const { bm, seller } = useShell()
  const t = (en: string, ms: string) => bm ? ms : en
  const items = [
    {
      heading: t("Single-transaction limit", "Had satu transaksi"),
      status: t("Demo check", "Semakan demo"),
      body: t(
        "In the full demo regime, individual orders above RM10,000 require buyer identification. Switch to relaxation to compare the consolidation route.",
        "Dalam rejim demo penuh, pesanan individu melebihi RM10,000 memerlukan pengenalan pembeli. Tukar kepada kelonggaran untuk membandingkan laluan penyatuan.",
      ),
    },
    {
      heading: t("Restricted activities", "Aktiviti terhad"),
      status: t("Seller input", "Input penjual"),
      body: t(
        "Under the full demo regime, restricted activities use the individual route. An explicit individual request uses that route in either regime. Activity mappings need lead verification.",
        "Dalam rejim demo penuh, aktiviti terhad menggunakan laluan individu. Permintaan khusus untuk invois individu menggunakan laluan ini dalam kedua-dua rejim. Pemetaan aktiviti perlu disemak oleh ketua.",
      ),
    },
    {
      heading: t("Monthly consolidation", "Penyatuan bulanan"),
      status: t("Local simulator", "Simulator tempatan"),
      body: t(
        "The queue groups all saved eligible sales for the current month. The simulator creates one demo invoice for General Public.",
        "Senarai menghimpunkan semua jualan layak yang disimpan untuk bulan semasa. Simulator mencipta satu invois demo untuk orang awam.",
      ),
    },
    {
      heading: t("Buyer data formats", "Format data pembeli"),
      status: t("Demo check", "Semakan demo"),
      body: t(
        "A business needs a TIN and registration number. An incomplete address produces a warning. Identifier format checks use the demo assumptions.",
        "Syarikat memerlukan TIN dan nombor pendaftaran. Alamat yang belum lengkap menghasilkan amaran. Semakan format pengenalan menggunakan andaian demo.",
      ),
    },
  ]
  return (
    <>
      {seller.data && <div className="rules-regime">
        <span>{t("Current demo regime", "Rejim demo semasa")}</span>
        <strong>{seller.data.regime === "full" ? t("Full", "Penuh") : t("Relaxation", "Kelonggaran")}</strong>
      </div>}
      <h1>{t("LHDN Compliance Guardrails", "Panduan semakan LHDN")}</h1>
      <p>{t("Checks used by this local demo.", "Semakan yang digunakan dalam demo tempatan ini.")}</p>
      <div className="rules-layout">
        <div className="rule-cards">
          {items.map(({ heading, status, body }, index) => (
            <section key={heading} className={"card rule-card rule-" + index}>
              <div className="rule-title"><h2>{heading}</h2><span>{status}</span></div>
              <p>{body}</p>
            </section>
          ))}
        </div>
        <aside className="card">
          <Profile />
          <details className="rules-extra">
            <summary>{t("Source amounts and issue time", "Amaun asal dan masa invois")}</summary>
            <p>{t("Uncertain readings require a human check. The demo preserves stated totals and checks a 72-hour issue window.", "Bacaan yang kurang pasti memerlukan semakan manusia. Demo mengekalkan jumlah tercatat dan menyemak tempoh 72 jam untuk pengeluaran invois.")}</p>
          </details>
          <h2>{t("Official sources", "Sumber rasmi")}</h2>
          <a href="https://www.hasil.gov.my/e-invois/">LHDN e-Invois ↗</a>
          <a href="https://sdk.myinvois.hasil.gov.my/">MyInvois SDK ↗</a>
        </aside>
      </div>
    </>
  )
}
