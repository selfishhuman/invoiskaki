"use client"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { SellerProfile } from "@/lib/schemas"
import type { Filter } from "@/lib/ledger"
import { useResource, api } from "./client"
const tabs = [
  ["/", "Home", "Utama", "M3 10l9-7 9 7v10h-6v-6H9v6H3z"],
  [
    "/invoices",
    "Invoices",
    "Invois",
    "M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h6",
  ],
  [
    "/rules",
    "Rules",
    "Panduan",
    "M3 5q5-2 9 1 5-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14",
  ],
  ["/menu", "Menu", "Menu", "M4 6h16 M4 12h16 M4 18h16"],
] as const
function useShellState() {
  const [lang, setLang] = useState<"en" | "ms">("en")
  const [filter, setFilter] = useState<Filter>("all"),
    [query, setQuery] = useState("")
  const scroll = useRef(0)
  const [epoch, refresh] = useState(0)
  const seller = useResource("seller", SellerProfile, epoch)
  const [updating, pending] = useState(false),
    [regimeError, failed] = useState(false)
  useEffect(() => {
    try {
      if (localStorage.getItem("ik.lang") === "ms") setLang("ms")
    } catch {}
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  function language(v: "en" | "ms") {
    setLang(v)
    try {
      localStorage.setItem("ik.lang", v)
    } catch {}
  }
  async function regime(value: "full" | "relaxation") {
    pending(true)
    failed(false)
    try {
      await api("seller", SellerProfile, "PATCH", { regime: value })
      refresh((n) => n + 1)
    } catch {
      failed(true)
    } finally {
      pending(false)
    }
  }
  return {
    bm: lang === "ms",
    lang,
    language,
    filter,
    setFilter,
    query,
    setQuery,
    scroll,
    epoch,
    seller,
    regime,
    updating,
    regimeError,
  }
}
const Context = createContext<ReturnType<typeof useShellState> | null>(null)
export function useShell() {
  const v = useContext(Context)
  if (!v) throw Error("Missing seller shell")
  return v
}
export function Shell({ children }: { children: ReactNode }) {
  const state = useShellState(),
    path = usePathname(),
    { bm } = state
  return (
    <Context.Provider value={state}>
      <a className="skip" href="#content">
        {bm ? "Langkau ke kandungan" : "Skip to content"}
      </a>
      <header>
        <div className="wrap top">
          <Link href="/" className="brand">
            <img src="/icon.svg" alt="" width="40" height="40" />
            InvoisKaki
          </Link>
          <div className="lang">
            {(["en", "ms"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={state.lang === l}
                onClick={() => state.language(l)}
              >
                {l === "en" ? "EN" : "BM"}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="wrap">
        <span className="badge">
          {bm ? "Demo · Tiada penghantaran rasmi" : "Demo · No filing"}
        </span>
        {children}
      </main>
      {!path.startsWith("/review/") && (
        <nav
          className="appnav"
          aria-label={bm ? "Navigasi utama" : "Main navigation"}
        >
          {tabs.map(([url, en, ms, d]) => (
            <Link
              key={url}
              aria-current={url === path ? "page" : undefined}
              href={url}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden
              >
                <path d={d} />
              </svg>
              {bm ? ms : en}
            </Link>
          ))}
        </nav>
      )}
    </Context.Provider>
  )
}
export function LoadState({
  error,
  retry,
}: {
  error?: string
  retry: () => void
}) {
  const { bm } = useShell()
  return (
    <div className="notice" role="status">
      {error
        ? bm
          ? "Tidak dapat memuatkan data."
          : "Could not load data."
        : bm
          ? "Memuatkan…"
          : "Loading…"}{" "}
      {error && <button onClick={retry}>{bm ? "Cuba lagi" : "Retry"}</button>}
    </div>
  )
}
export function Profile() {
  const { bm, seller, regime, updating, regimeError } = useShell()
  return seller.data ? (
    <div className="profile">
      <div>
        <small>{bm ? "Penjual demo" : "Demo seller"}</small>
        <strong>{seller.data.name}</strong>
      </div>
      <label>
        {bm ? "Rejim demo" : "Demo regime"}{" "}
        <select
          value={seller.data.regime}
          disabled={updating}
          onChange={(e) =>
            void regime(e.target.value === "full" ? "full" : "relaxation")
          }
        >
          <option value="full">{bm ? "Penuh" : "Full"}</option>
          <option value="relaxation">
            {bm ? "Kelonggaran" : "Relaxation"}
          </option>
        </select>
      </label>
      {regimeError && (
        <p role="alert">
          {bm
            ? "Gagal menyimpan rejim. Cuba lagi."
            : "Could not save the regime. Try again."}
        </p>
      )}
    </div>
  ) : (
    <LoadState {...seller} />
  )
}
