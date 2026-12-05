import { handle, json, failure } from "@/lib/http"
import { extractReceipt } from "@/lib/extract/request"
import { withStore } from "@/lib/store"
export function POST(req:Request) {
  return handle(async()=>{
    const origin=req.headers.get("origin")
    if((origin && new URL(origin).host!==(req.headers.get("host")??new URL(req.url).host)) || req.headers.get("sec-fetch-site")==="cross-site") return failure(403,"FOREIGN_ORIGIN","Use the seller app to upload a receipt.")
    const {result,source}=await extractReceipt(req)
    return json(withStore(s=>s.create(result,new Date(),source)),201)
  })
}
