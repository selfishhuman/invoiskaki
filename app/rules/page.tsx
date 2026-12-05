"use client"
import { Profile, useShell } from "../shell"
export default function Rules() {
  const { bm } = useShell()
  const items = bm
    ? [
        [
          "Maklumat pembeli",
          "Syarikat memerlukan TIN dan BRN. Untuk Ahmad Catering hanya TIN belum diisi. Alamat yang belum lengkap menghasilkan amaran.",
        ],
        [
          "Jumlah dan laluan",
          "Dalam demo rejim penuh, pesanan individu melebihi RM10,000 memerlukan pengenalan pembeli. Tukar kepada kelonggaran untuk membandingkan laluan penyatuan.",
        ],
        [
          "Semak nilai asal",
          "Jumlah pada resit RM265 dikekalkan. Item berjumlah RM255. Sahkan bacaan yang kurang pasti sebelum meneruskan.",
        ],
        [
          "Masa dan had",
          "Semak masa invois dalam tempoh 72 jam. Tiada dokumen dihantar ke MyInvois. Corak ID dan pilihan rejim ialah andaian demo yang belum disahkan.",
        ],
      ]
    : [
        [
          "Buyer details",
          "A business needs a TIN and registration number. Ahmad Catering is missing only its TIN. An incomplete address produces a warning.",
        ],
        [
          "Amounts and routing",
          "In the full demo regime, an individual order above RM10,000 needs buyer identification. Switch to relaxation to compare consolidation eligibility.",
        ],
        [
          "Source values",
          "The handwritten receipt states RM265. Its lines add up to RM255. Uncertain readings need a human check.",
        ],
        [
          "Timing and limits",
          "The demo checks a 72-hour issue window. No document is filed with MyInvois. ID patterns and regime selection are unverified demo assumptions.",
        ],
      ]
  return (
    <>
      <div className="eyebrow">{bm ? "RUJUKAN DEMO" : "DEMO REFERENCE"}</div>
      <h1>{bm ? "Panduan semakan" : "Rules guide"}</h1>
      <p>
        {bm
          ? "Panduan ini menerangkan semakan dalam demo tempatan."
          : "These notes explain the checks used by the local demo."}
      </p>
      <div className="columns">
        <section className="card guide">
          {items.map(([h, b]) => (
            <section key={h}>
              <h2>{h}</h2>
              <p>{b}</p>
            </section>
          ))}
        </section>
        <aside className="card">
          <Profile />
          <h2>{bm ? "Sumber rasmi" : "Official sources"}</h2>
          <a href="https://www.hasil.gov.my/e-invois/">LHDN e-Invois ↗</a>
          <a href="https://sdk.myinvois.hasil.gov.my/">MyInvois SDK ↗</a>
        </aside>
      </div>
    </>
  )
}
