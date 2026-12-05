import { BatchSelection } from "@/lib/batch"
import { body, handle, json } from "@/lib/http"
import { withStore } from "@/lib/store"
export const dynamic="force-dynamic"
export const GET=()=>handle(()=>json(withStore(s=>s.queue())))
export const POST=(req:Request)=>handle(async()=>{
  const input=await body(req,BatchSelection), result=withStore(s=>s.submitBatch(input))
  return json(result,result.status==="submitted"?202:200)
})
