import { mkdirSync, copyFileSync, cpSync } from "node:fs"
import { join } from "node:path"
const p="node_modules/pdfjs-dist", dest="public/receipt-assets"
mkdirSync(dest,{recursive:true})
copyFileSync(join(p,"LICENSE"),join(dest,"LICENSE.txt"))
for(const file of ["pdf.min.mjs","pdf.worker.min.mjs","pdf.renderer.min.mjs"]) copyFileSync(join(p,"legacy/build",file),join(dest,file))
for(const folder of ["cmaps","standard_fonts","wasm","iccs"]) cpSync(join(p,folder),join(dest,folder),{recursive:true})
