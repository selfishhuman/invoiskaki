import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {tickets,render} from './brief.mjs'
const read=p=>readFileSync(p,'utf8').replaceAll('\r','')
const json=p=>JSON.parse(read(p))
const manifest=json('fixtures/manifest.json')
assert.equal(new Set(manifest.map(x=>x.id)).size,manifest.length)
assert.ok(manifest.length>=6)
const codes=name=>new Set(json('prep-data/'+name+'.json').map(x=>x.code))
const classes=codes('classification-codes'),tax=codes('tax-types'),states=codes('state-codes')
assert.ok(codes('unit-types').has('C62'))
assert.ok(json('prep-data/ubl-invoice-1.0-sample.json').Invoice)
for(const f of manifest){
 const d=json('fixtures/'+f.expected), input=readFileSync('fixtures/'+f.input.file)
 assert.ok(input.length && f.title && f.titleMs)
 if(f.input.kind==='image')assert.equal(input.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 assert.equal(d.source,f.input.source)
 assert.ok(Number.isFinite(Date.parse(d.issueDate)))
 if(d.buyer.address)assert.ok(states.has(d.buyer.address.state))
 for(const l of d.lines)assert.ok(Number.isSafeInteger(l.unitPrice)&&classes.has(l.classification)&&tax.has(l.taxType))
 for(const [path,v] of Object.entries(d.confidence)){
   assert.ok(v>=0&&v<=1)
   assert.notEqual(path.split('.').reduce((o,k)=>o?.[k],d),undefined,path)
 }
 const sum=d.lines.reduce((s,l)=>s+Math.round(l.qty*l.unitPrice)-(l.discount??0),0)
 assert.equal(d.totals.currency,'MYR')
 if(f.id==='04-handwritten-receipt'){
   assert.equal(sum,25500)
   assert.equal(d.totals.subtotal,26500)
   assert.equal(d.totals.total,26500)
   console.log('Expected mismatch preserved: written RM265, calculated RM255')
 }else{assert.equal(sum,d.totals.subtotal);assert.equal(sum+d.totals.tax,d.totals.total)}
 if(f.id==='06-ahmad-tin-only')assert.ok(d.buyer.brn&&!d.buyer.tin&&d.totals.total===1240000)
 console.log(f.id,'RM'+(d.totals.total/100).toFixed(2))
}
assert.equal(new Set(tickets.map(t=>t.title.split(' ')[0])).size,13)
assert.equal(read('TEAM.html'),render(),'Run node scripts/brief.mjs after editing tickets or brand assets')
assert.equal((render().match(/<details>/g)||[]).length,tickets.length)
for(const p of ['README.md','AGENTS.md','PROMPTS.md','TEAM.html','invoiskaki_product_ux_specification.md',...['docs','prep-data'].flatMap(dir=>readdirSync(dir).filter(n=>n.endsWith('.md')).map(n=>dir+'/'+n))]){
 for(const m of read(p).matchAll(/(?:\]\(|href=")([^)"\s]+)/g)){
   const link=m[1].split('#')[0]
   if(link&&!link.includes('://'))assert.ok(existsSync(resolve(dirname(p),link)),p+' → '+link)
 }
}
console.log('Kit checks passed. Fixture integrity, local links and all thirteen briefing prompts verified.')
