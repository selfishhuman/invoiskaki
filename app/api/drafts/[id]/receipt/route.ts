import {readFile} from "node:fs/promises"
import {join} from "node:path"
import {draftId,handle,failure} from "@/lib/http"
import {withStore} from "@/lib/store"
export function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 return handle(async()=>{
   const id=draftId((await params).id)
   const found=withStore(s=>({file:s.originalReceipt(id),example:s.get(id).capture?.receipt04}))
   const file=found.file??(found.example?{mime:"image/png",bytes:await readFile(join(process.cwd(),"fixtures","04-handwritten-receipt.png"))}:undefined)
   if(!file)return failure(404,"NO_RECEIPT","No saved original receipt.")
   const pdf=file.mime==="application/pdf", ext=pdf?"pdf":file.mime==="image/png"?"png":"jpg"
   const attachment=pdf||new URL(req.url).searchParams.get("download")==="1"
   return new Response(new Uint8Array(file.bytes),{headers:{
     "Content-Type":file.mime,"Content-Disposition":(attachment?"attachment":"inline")+'; filename="receipt.'+ext+'"',
     "Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
     "Cross-Origin-Resource-Policy":"same-origin","Content-Security-Policy":"sandbox; default-src 'none'"
   }})
 })
}
