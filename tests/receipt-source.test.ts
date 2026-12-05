import {it,expect,afterEach,vi} from "vitest"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {readFile} from "node:fs/promises"
import {PDFDocument} from "pdf-lib"
import {POST} from "@/app/api/receipt-capture/route"
import {GET} from "@/app/api/drafts/[id]/receipt/route"
import {withStore} from "@/lib/store"
const dirs:string[]=[]
function setup(){const dir=mkdtempSync(join(tmpdir(),"receipt-"));dirs.push(dir);vi.stubEnv("INVOISKAKI_DATA_DIR",dir);vi.stubEnv("DEMO_CACHE","1")}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();for(const d of dirs.splice(0))rmSync(d,{recursive:true,force:true})})
const upload=(bytes:Uint8Array,mime:string,headers: Record<string,string>={})=>{
 const form=new FormData();form.set("image",new Blob([new Uint8Array(bytes)],{type:mime}),"private-original")
 return new Request("http://localhost/api/receipt-capture",{method:"POST",body:form,headers})
}
it("preserves only the correct source and keeps receipt bytes out of draft and ledger metadata",async()=>{
 setup()
 const files=["04-receipt.pdf","04-handwritten-receipt.png"]
 for(const [i,name] of files.entries()){
  const b=await readFile("fixtures/"+name), mime=i?"image/png":"application/pdf"
  const r=await POST(upload(b,mime));expect(r.status).toBe(201)
  const json=await r.json()
  expect(json.capture).toMatchObject({receiptMime:mime,receipt04:false})
  expect(JSON.stringify(json)).not.toContain("private-original")
  const reply=await GET(new Request("http://localhost/source"),{params:Promise.resolve({id:json.id})})
  expect(Buffer.from(await reply.arrayBuffer())).toEqual(b)
  expect(reply.headers.get("content-type")).toBe(mime)
 }
 expect(JSON.stringify(withStore(s=>s.list()))).not.toContain("receiptMime")
})
it("rejects mislabeled, corrupt, excess-page and unknown offline inputs without creating an invoice",async()=>{
 setup()
 const d=await PDFDocument.create();for(let n=0;n<11;n++)d.addPage();const pdf=await d.save()
 expect((await POST(upload(pdf,"application/pdf"))).status).toBe(415)
 expect((await POST(upload(pdf,"image/png"))).status).toBe(415)
 expect((await POST(upload(Buffer.from("%PDF-invalid"),"application/pdf"))).status).toBe(415)
 expect((await POST(upload(pdf,"application/pdf",{origin:"https://other.invalid"}))).status).toBe(403)
 d.removePage(0);expect((await POST(upload(await d.save(),"application/pdf"))).status).toBe(503)
 expect(withStore(s=>s.list())).toHaveLength(0)
})
