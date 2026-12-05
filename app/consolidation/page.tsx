"use client"
import Link from "next/link"
import {useRouter} from "next/navigation"
import {useRef,useState} from "react"
import {Queue} from "@/lib/batch"
import {DraftRecord} from "@/lib/schemas"
import {formatRM} from "@/lib/money"
import {api,useResource} from "../client"
import {useShell,LoadState} from "../shell"
export default function Consolidation(){
 const {bm,epoch}=useShell(), t=(en:string,ms:string)=>bm?ms:en, router=useRouter()
 const q=useResource("consolidation",Queue,epoch), [month,setMonth]=useState(""), [selected,select]=useState<Record<string,number>>({})
 const [busy,wait]=useState(false), [error,fail]=useState(""), flight=useRef(false)
 const orders=q.data?.orders??[], months=[...new Set(orders.map(r=>r.day.slice(0,7)))].sort().reverse()
 const active=months.includes(month)?month:months[0], rows=orders.filter(r=>r.day.startsWith(active??"!"))
 const chosen=rows.filter(r=>selected[r.id]===r.revision), sum=(list:typeof rows)=>list.reduce((n,r)=>n+r.total,0)
 async function send(){
   if(flight.current || !chosen.length)return
   flight.current=true;wait(true);fail("")
   try{
     const result=await api("consolidation",DraftRecord,"POST",{month:active,orders:chosen.map(({id,revision})=>({id,revision}))})
     router.push("/review/"+result.id)
   }catch(e){fail(e instanceof Error?e.message:"ERROR");select({});q.retry();flight.current=false;wait(false)}
 }
 return <div className="batch-queue"><Link href="/menu">← Menu</Link><h1>{t("Consolidation queue","Senarai penyatuan")}</h1>
 <p>{t("Select sales from one month to create one demo invoice for General Public. Only eligible, checked orders appear here.","Pilih jualan daripada satu bulan untuk menghasilkan satu invois demo bagi orang awam. Hanya pesanan yang layak dan telah disemak dipaparkan.")}</p>
 <Link href="/">{t("Add an order","Tambah pesanan")}</Link>
 {error&&<p role="alert">{error==="BATCH_CHANGED"?t("A selected order changed. Check the refreshed queue and select again.","Pesanan terpilih telah berubah. Semak senarai terkini dan pilih semula."):t("Could not confirm submission. Check the invoice ledger before trying again.","Penghantaran tidak dapat disahkan. Semak senarai invois sebelum mencuba lagi.")}</p>}
 {!q.data?<LoadState {...q}/>:!rows.length?<p role="status">{t("No eligible orders. For rehearsal, create sample 05 on Home.","Tiada pesanan layak. Untuk latihan, cipta contoh 05 di Utama.")}</p>:<section className="card">
 <label>{t("Sales month","Bulan jualan")}<select disabled={busy} value={active} onChange={e=>{setMonth(e.target.value);select({})}}>{months.map(m=><option key={m}>{m}</option>)}</select></label>
 <p>{t("Eligible sales this month","Jualan layak bulan ini")} · {formatRM(sum(rows))}</p>
 {[...new Set(rows.map(r=>r.day))].sort().map(day=><fieldset key={day} disabled={busy}><legend>{day} · {formatRM(sum(rows.filter(r=>r.day===day)))}</legend>
 {rows.filter(r=>r.day===day).map(r=><label key={r.id} style={{display:"flex",alignItems:"center",gap:12,minHeight:44}}><input type="checkbox" style={{width:22,height:22,minHeight:22}} checked={selected[r.id]===r.revision} onChange={e=>{const next={...selected};if(e.target.checked)next[r.id]=r.revision;else delete next[r.id];select(next)}}/>{r.invoiceNo} · {formatRM(r.total)}</label>)}</fieldset>)}
 <p aria-live="polite">{t("Selected","Dipilih")} · {chosen.length} · {formatRM(sum(chosen))}</p>
 <button className="primary" type="button" disabled={!chosen.length||busy} onClick={send}>{busy?t("Submitting…","Menghantar…"):t("Submit one batch to simulator","Hantar satu kelompok ke simulator")}</button></section>}
 </div>}
