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
    "LHDN Rules",
    "Panduan LHDN",
    "M3 5q5-2 9 1 5-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14",
  ],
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
  const state = useShellState()
  const path = usePathname()
  const { bm } = state
  const review = path.startsWith("/review/")
  const menu = path === "/menu"
  const queue = path === "/consolidation"
  const welcome = path === "/welcome"

  return (
    <Context.Provider value={state}>
      <a className="skip" href="#content">
        {bm ? "Langkau ke kandungan" : "Skip to content"}
      </a>
      {welcome ? (
        <main id="content" className="welcome-screen" tabIndex={-1}>
          <img src="/icon.svg" alt="" width="80" height="80" />
          <h1 className="wordmark">Invois<span>Kaki</span></h1>
          <p>{bm ? "Daripada mesej WhatsApp ke e-invois demo." : "From WhatsApp orders to demo e-invoices."}</p>
          <Link href="/" className="primary">
            {bm ? "Mula" : "Begin"}
          </Link>
          <DemoLabel />
        </main>
      ) : (
        <>
          {!review && <header className="app-header">
            <div className="wrap top">
              <Link href={queue ? "/menu" : menu ? "/" : "/menu"} className="shell-icon" aria-label={queue || menu ? (bm ? "Kembali" : "Back") : "Menu"}>
                <Icon path={queue || menu ? icons.back : icons.menu} />
              </Link>
              <Link href="/" className="brand wordmark" aria-label="InvoisKaki">
                <img src="/icon.svg" alt="" width="27" height="27" />
                <span>Invois<span>Kaki</span></span>
              </Link>
              <Link href="/menu#seller-settings" className="shell-icon account" aria-label={bm ? "Tetapan penjual" : "Seller settings"}>
                <Icon path={icons.account} />
              </Link>
            </div>
          </header>}
          <main id="content" tabIndex={-1} className={"wrap" + (menu ? " menu-drawer" : "") + (review ? " review-page" : "")}>
            <DemoLabel />
            {children}
          </main>
          {!queue && !menu && (
            <nav className="appnav" aria-label={bm ? "Navigasi utama" : "Main navigation"}>
              {tabs.map(([url, en, ms, d]) => (
                <Link key={url} aria-current={url === path || (url === "/invoices" && review) ? "page" : undefined} href={url}>
                  <Icon path={d} />
                  {bm ? ms : en}
                </Link>
              ))}
            </nav>
          )}
        </>
      )}
    </Context.Provider>
  )
}

const icons = {
  back: "M19 12H5m7 7-7-7 7-7",
  menu: "M4 6h16M4 12h16M4 18h16",
  account: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

export function LanguagePicker() {
  const { lang, language, bm } = useShell()
  return <div className="lang" role="group" aria-label={bm ? "Bahasa paparan" : "Display language"}>
    <button type="button" aria-pressed={lang === "en"} onClick={() => language("en")}>EN</button>
    <button type="button" aria-pressed={lang === "ms"} onClick={() => language("ms")}>BM</button>
  </div>
}

function DemoLabel() {
  const { bm } = useShell()
  return <span className="badge">{bm ? "Demo · Tiada penghantaran rasmi" : "Demo · No filing"}</span>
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
