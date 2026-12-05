"use client"
import {useState} from "react"
import type {DraftRecord} from "@/lib/schemas"
export function OriginalReceipt({record,bm}:{record:DraftRecord;bm:boolean}){
 const [opened,setOpen]=useState(false)
 const mime=record.capture?.receiptMime, example=!mime && record.capture?.receipt04
 if(!mime && !example)return null
 const url="/api/drafts/"+record.id+"/receipt", pdf=mime==="application/pdf"
 const title=example?(bm?"Lihat resit demo asal":"View original demo receipt"):(bm?"Lihat resit asal":"View original receipt")
 return <details className="receipt-source" onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary>{title}</summary>
 {opened&&<>{pdf?<iframe title={bm?"PDF resit asal":"Original receipt PDF"} style={{width:"100%",height:"min(65vh,640px)",border:0}} src={"/receipt-reader.html?id="+record.id+"&lang="+(bm?"ms":"en")}/>:<img src={url} alt={example?(bm?"Resit menunjukkan 3 dulang pada RM45, 2 dulang pada RM60 dan jumlah bertulis RM265.":"Receipt showing 3 trays at RM45, 2 trays at RM60 and a handwritten total of RM265."):(bm?"Resit asal yang dimuat naik":"Original uploaded receipt")}/>}
 <a className="back" href={url+"?download=1"} download>{bm?"Muat turun resit asal":"Download original receipt"}</a></>}
 </details>
}
