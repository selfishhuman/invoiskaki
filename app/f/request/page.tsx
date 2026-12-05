"use client"
import { useEffect } from "react"

// Older local drafts shared the buyer credential in the fragment.
export default function LegacyBuyerLink() {
  useEffect(() => {
    const token = window.location.hash.slice(1)
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return
    const lang = new URLSearchParams(window.location.search).get("lang") === "ms" ? "ms" : "en"
    window.location.replace("/f/" + token + "?lang=" + lang)
  }, [])
  return <main className="wrap"><h1>InvoisKaki</h1>
    <p>Opening buyer link… / Membuka pautan pembeli…</p>
    <p>If the form does not open, ask the seller for a new link. / Jika borang tidak dibuka, minta pautan baharu daripada penjual.</p>
  </main>
}
