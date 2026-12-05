import {expect,it,beforeEach,afterEach,vi} from "vitest"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {withStore} from "@/lib/store"
import {fixtures} from "@/lib/fixtures"
import {BatchSelection} from "@/lib/batch"
import {buildUBL,wrapUBL} from "@/lib/mock/ubl"
import {examine} from "@/lib/mock/verify"
let dir:string
const now=new Date("2026-12-05T04:00:00Z"), later=new Date(+now+4000)
beforeEach(()=>{dir=mkdtempSync(join(tmpdir(),"ik-batch-"));vi.stubEnv("INVOISKAKI_DATA_DIR",dir)})
afterEach(()=>{vi.unstubAllEnvs();rmSync(dir,{recursive:true,force:true})})
async function create(n=5,stamp=now){const f=(await fixtures())[n-1];return withStore(s=>s.create({draft:f.draft,derivedFields:f.derivedFields},stamp))}
const order=(r:{id:string;revision:number})=>({id:r.id,revision:r.revision})
it("creates exactly one frozen simulator document and locks its source sales without leaking their buyer names",async()=>{
 const a=await create(), b=await create();await create(1)
 const input={month:"2026-12",orders:[order(a),order(b)]}
 withStore(s=>{
  expect(s.queue(now).orders).toHaveLength(2)
  const r=s.submitBatch(input,now)
  expect(r.status).toBe("submitted"); expect(r.draft.totals.total).toBe(120000);expect(r.batch?.orders.map(m=>m.invoiceNo)).toEqual([a.invoiceNo,b.invoiceNo])
  expect(r.draft.lines).toHaveLength(2)
  const doc=wrapUBL(buildUBL(r.snapshot!),r.invoiceNo)
  expect(examine(doc,now)).toEqual({result:"PARTY_IDENTITY"})
  expect(examine(doc,now,true)).toEqual({result:null})
  expect(Buffer.from(doc.document,"base64").toString()).not.toContain(a.draft.buyer.name)
  expect(s.queue(now).orders).toHaveLength(0);expect(()=>s.submitBatch(input,now)).toThrow()
  const locked=s.get(a.id,now)
  expect(()=>s.update(a.id,{revision:locked.revision,draft:a.draft,confirmed:{}},now)).toThrow()
  expect(()=>s.submit(a.id,locked.revision,now)).toThrow()
  expect(s.get(r.id,later).status).toBe("valid")
  expect(s.list(later).filter(r=>r.isBatch)).toHaveLength(1)
 });expect(withStore(s=>s.queue(later).orders)).toEqual([])
})
it("revalidates all members atomically including month, revision, current regime and unresolved checks",async()=>{
 const a=await create(),b=await create(3),business=await create(1),old=await create(5,new Date("2026-11-30T15:59:00Z"))
 const dirty=await create()
 withStore(s=>{
  s.update(dirty.id,{revision:1,draft:{...dirty.draft,confidence:{"lines.0.qty":0.4}},confirmed:{}},now)
  s.patchSeller({regime:"relaxation"}); expect(s.queue(now).orders.map(r=>r.id)).toContain(b.id)
  s.patchSeller({regime:"full"})
  for(const bad of [order(b),order(business),order(old),order(s.get(dirty.id,now)),{id:a.id,revision:7}])
   expect(()=>s.submitBatch({month:"2026-12",orders:[order(a),bad]},now)).toThrow()
  expect(BatchSelection.safeParse({month:"2026-12",orders:[order(a),order(a)]}).success).toBe(false)
  expect(s.queue(now).orders.map(r=>r.id)).toEqual(expect.arrayContaining([a.id,old.id]))
  expect(s.list(now).some(r=>r.isBatch)).toBe(false)
 })
})
it("keeps rejected batch history and releases its sources to retry after correction",async()=>{
 const a=await create()
 withStore(s=>{
  const good=s.seller().tin;s.patchSeller({tin:"invalid"})
  const r=s.submitBatch({month:"2026-12",orders:[order(a)]},now)
  expect(s.get(r.id,later).status).toBe("invalid")
  expect(s.get(r.id,later).snapshot?.mockReason).toBe("PARTY_IDENTITY")
  expect(()=>s.reopenRejected(r.id,s.get(r.id,later).revision,later)).toThrow()
  s.patchSeller({tin:good});const source=s.queue(later).orders[0]
  const next=s.submitBatch({month:"2026-12",orders:[order(source)]},later)
  expect(next.id).not.toBe(r.id);expect(s.get(next.id,new Date(+later+4000)).status).toBe("valid")
 })
})
