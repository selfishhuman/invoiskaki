const args=new URLSearchParams(location.search), id=args.get("id"), bm=args.get("lang")==="ms"
const t=(a,b)=>bm?b:a, by=id=>document.getElementById(id)
document.documentElement.lang=bm?"ms":"en"
const prev=by("prev"), next=by("next"), zoom=by("zoom"), status=by("status"), canvas=by("page")
prev.setAttribute("aria-label",t("Previous page","Halaman sebelumnya"))
next.setAttribute("aria-label",t("Next page","Halaman seterusnya"))
zoom.setAttribute("aria-label",t("Zoom","Zum"))
let doc, current=1, enlarged=false
async function render(){
 prev.disabled=next.disabled=zoom.disabled=true
 try {
  const page=await doc.getPage(current), base=page.getViewport({scale:1})
  const viewport=page.getViewport({scale:Math.min(2000/base.width,2600/base.height)})
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
  await page.render({canvas,viewport,annotationMode:0}).promise
  status.textContent=t("Page","Halaman")+" "+current+" / "+doc.numPages
  prev.disabled=current===1;next.disabled=current===doc.numPages;zoom.disabled=false
 } catch {failed()}
}
function failed(){status.textContent=t("Preview unavailable. Download the original below.","Pratonton tidak tersedia. Muat turun fail asal di bawah.")}
prev.onclick=()=>{current--;void render()};next.onclick=()=>{current++;void render()}
zoom.onclick=()=>{enlarged=!enlarged;canvas.style.width=enlarged?"180%":"100%";zoom.textContent=enlarged?"−":"+"}
try{
 status.textContent=t("Opening original…","Membuka fail asal…")
 if(!/^[a-f\d-]{36}$/i.test(id??""))throw Error()
 const pdf=await import("/receipt-assets/pdf.min.mjs")
 pdf.GlobalWorkerOptions.workerSrc="/receipt-assets/pdf.worker.min.mjs"
 pdf.GlobalWorkerOptions.rendererSrc="/receipt-assets/pdf.renderer.min.mjs"
 const res=await fetch("/api/drafts/"+id+"/receipt",{cache:"no-store"})
 if(!res.ok)throw Error()
 doc=await pdf.getDocument({data:new Uint8Array(await res.arrayBuffer()),enableXfa:false,maxImageSize:16000000,cMapUrl:"/receipt-assets/cmaps/",cMapPacked:true,standardFontDataUrl:"/receipt-assets/standard_fonts/",wasmUrl:"/receipt-assets/wasm/",iccUrl:"/receipt-assets/iccs/"}).promise
 await render()
}catch{failed()}
