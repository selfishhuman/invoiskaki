import {readFileSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const read = p => readFileSync(p,'utf8').replaceAll('\r','').trim()
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const [intro,...parts] = read('PROMPTS.md').split(/^## /m)
const common = intro.split('\n> ')[1].trim()
export const tickets = parts.map(part=>{
  const [title,branch,...body] = part.trim().split('\n')
  return {title,branch:branch.replaceAll('`',''),body:body.join('\n').trim()}
})
const roles = [
 ['selfishhuman','Technical lead and merge owner','Start A1. Build the app, resolve QA findings and merge reviewed changes.',/^[ABCD]/],
 ['StickBide','Mobile and usability QA','Start Q1. Check phone layouts, language, buyer forms and sharing.',/^Q1 /],
 ['azurekso42','Rules and integration QA','Start Q2. Verify all six orders, request security, submission gates and PDF totals.',/^Q2 /],
 ['GlennLeeWenHan','Pitch and UI research','Start P1. Own UI research and pitching. Share findings with the lead, time the demo and rehearse a backup.',/^P1 /]
]
export function render(){
return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>InvoisKaki · Team kickoff</title><style>
${read('brand/theme.css')}
*{box-sizing:border-box}body{margin:0;background:var(--ik-paper);color:var(--ik-ink);font:17px/1.55 var(--ik-font)}
main{width:min(1080px,92%);margin:30px auto 65px}header{background:var(--ik-ink);color:white;padding:clamp(22px,5vw,52px);border-radius:24px}
header svg{width:52px;vertical-align:middle;margin-right:10px}header b{font-size:1.35rem}header p{margin:0;max-width:65ch;color:var(--ik-mint)}
h1{font-size:clamp(2rem,6vw,4.5rem);line-height:1.06;letter-spacing:-.045em;margin:30px 0 16px}
h2{margin:32px 0 10px;line-height:1.25}h3{margin:8px 0}a{color:var(--ik-primary);text-underline-offset:3px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
article,aside{background:white;border:1px solid #cddbd6;border-radius:16px;padding:22px;overflow-wrap:anywhere}
aside{background:var(--ik-mint);margin-top:22px}aside h2{margin-top:0}
small{font-weight:650;color:var(--ik-muted)}.tag{background:var(--ik-accent);padding:4px 12px;border-radius:30px;font-weight:750;font-size:.9rem}
details{border-top:1px solid #cddbd6;margin-top:14px}summary{cursor:pointer;min-height:48px;padding:12px 0;font-weight:650}
pre{white-space:pre-wrap;font:inherit;font-size:.95rem;overflow-wrap:anywhere}button{font:inherit;min-height:44px;border:none;border-radius:10px;padding:8px 16px;color:white;background:var(--ik-primary);cursor:pointer}
nav{display:flex;flex-wrap:wrap;gap:12px 22px;margin:18px 0}li{margin:8px 0}
@media(max-width:720px){.grid{grid-template-columns:1fr}main{margin-top:14px}}
@media print{button,nav{display:none}article{break-inside:avoid}.grid{display:block}}
</style></head><body><main>
<header>${read('brand/mark.svg')}<b>InvoisKaki</b><h1>From chat to invoice.</h1>
<p>Four people, one private GitHub repository. Build in Codex, review together and demonstrate with synthetic orders. Every submission stays local.</p></header>
<nav><a href="https://github.com/selfishhuman/invoiskaki/issues">Live GitHub issues</a><a href="docs/team.md">Setup and Git commands</a><a href="invoiskaki_product_ux_specification.md">Merged product spec</a><a href="docs/contract.md">API contract</a><a href="AGENTS.md">Codex instructions</a><a href="docs/showcase.md">Showcase and Q&amp;A</a></nav>
<h2>How we share the work</h2>
<ol><li>Accept your GitHub invitation and open your ticket. The issue holds test results, decisions and blockers.</li>
<li>For file changes, clone the repo, open it in Codex and branch from main. Expand your ticket below to copy its prompt.</li>
<li>QA records the tested commit and steps to reproduce each defect. Use WhatsApp for urgent issue links.</li>
<li>selfishhuman merges reviewed changes. Rehearse together from the same commit.</li></ol>
<h2>Your team and starting tickets</h2><p>StickBide and azurekso42 can implement UI changes on separate branches from main and test the result. selfishhuman owns core logic, live-credit checks and merges. Glenn owns the showcase, UI research and Q&A. Mark untested steps clearly until the app is ready.</p>
<section class="grid">${roles.map(([name,role,task,match])=>{
 return `<article><span class="tag">@${name}</span><h3>${esc(role)}</h3><p>${esc(task)}</p>${tickets.filter(t=>match.test(t.title)).map(t=>`<details><summary>${esc(t.title)}</summary><small>${esc(t.branch)}</small><pre>${esc(common+'\n\n'+t.title+'\n'+t.branch+'\n\n'+t.body)}</pre><button type="button" aria-live="polite">Copy Codex prompt</button></details>`).join('')}</article>`
}).join('')}</section>
<aside><h2>Rehearse from main</h2>Freeze features at 15:30 MYT. Run without keys on one shared demo server. GlennLeeWenHan presents the RM890 lunch and the wedding comparison. StickBide answers the TIN-only request. azurekso42 checks the results. selfishhuman runs the demo server. Check the PDF says Demo and repeat in both languages.</aside>
<p><small>This briefing travels with the kit. GitHub holds live assignments and progress.</small></p></main>
<script>
for(const b of document.querySelectorAll('button')) b.onclick=async()=>{
 const p=b.previousElementSibling
 try{await navigator.clipboard.writeText(p.textContent);b.textContent='Copied'}
 catch{const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Selected · use Copy'}
}
</script></body></html>\n`
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) writeFileSync('TEAM.html',render())
