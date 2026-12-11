const { chromium } = require('playwright');
// Usage: build the site (node scripts/build.mjs), then
//   LIBS=/path/to/node_modules node tests/round10-browser.cjs
// LIBS must hold exceljs, jspdf, jspdf-autotable and xlsx (npm i exceljs jspdf jspdf-autotable xlsx); Playwright's
// Chromium must be installed. CDN requests are served from LIBS. Downloads go to a temporary folder.
const path=require('path'), fs=require('fs'), os=require('os');
const L=(process.env.LIBS||path.join(__dirname,'..','node_modules'))+'/';
const SS=fs.mkdtempSync(path.join(os.tmpdir(),'lc-'))+'/'; fs.mkdirSync(SS+'dl');
const PAGE='file://'+path.join(__dirname,'..','_site','index.html');
const ExcelJS=require(L+'exceljs');
const MAP={'jspdf.umd.min.js':L+'jspdf/dist/jspdf.umd.min.js','jspdf.plugin.autotable.min.js':L+'jspdf-autotable/dist/jspdf.plugin.autotable.min.js','xlsx.full.min.js':L+'xlsx/dist/xlsx.full.min.js','exceljs.min.js':L+'exceljs/dist/exceljs.min.js'};
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1100,height:2600},acceptDownloads:true});
await ctx.route(/cdnjs\.cloudflare\.com/,r=>{const f=Object.keys(MAP).find(k=>r.request().url().endsWith(k));return f?r.fulfill({path:MAP[f],contentType:'application/javascript'}):r.abort();});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(PAGE); await p.evaluate(()=>localStorage.clear()); await p.reload();
const st=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('-v1')))).state);
const setState=async (s,raw)=>{s=raw?s:await p.evaluate(s=>{ const h=s.hvac||{}; if(h.together&&h.togetherKey==null) h.togetherKey=LC.hvKey(s); if(String(h.togetherNote||'').trim()&&h.noteKey==null) h.noteKey=LC.noteKey(s); if(h.hpCoolSeparate&&h.sepKey==null) h.sepKey=LC.hvKey(s); return s; },JSON.parse(JSON.stringify(s))); s={...s}; delete s.importProblems; delete s.importIssues; (s.evse||[]).forEach(r=>delete r.importIssue);await p.evaluate(s=>localStorage.setItem(Object.keys(localStorage).find(k=>k.endsWith('-v1')),JSON.stringify({state:s,example:false})),s);await p.reload();};
const prov=()=>p.evaluate(()=>/PROVISIONAL/.test(document.querySelector('.plate').innerText)?'PROV':'final');
const total=()=>p.evaluate(()=>{const t=[...document.querySelectorAll('.ws tr')].map(r=>r.innerText.replace(/\s+/g,' ')); return t[t.length-1];});
const ok=async(n,c)=>{console.log((c?'PASS ':'FAIL ')+n); if(!c) console.log('   ', await p.evaluate(()=>{return (document.querySelector('.provbox')||{}).innerText;}));};
const xlsx=async name=>{const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#xlsBtn')]); const f=SS+'dl/'+name; await dl.saveAs(f); return f;};
const load=async f=>{await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.setInputFiles('#fileIn',f); await p.waitForTimeout(1500);};
const editWb=async (f,out,fn)=>{const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile(f); const ws=wb.getWorksheet('Inputs'); fn(ws); await wb.xlsx.writeFile(out); return out;};
const findRow=(ws,id)=>{let r=null; ws.eachRow((row,i)=>{ if(row.getCell(1).value===id) r=i; }); return r;};
await p.fill('#sqft','2000'); let s=await st();
s={...s,hvac:{heatSrc:{furnace:true},interlock:false},hvComp:[],hvSupp:[],hvHeat:[{name:'Furnace',qty:1,va:10000}],hvCool:[{name:'AC',qty:1,va:9600}],hvAir:[],evse:[]};
await setState(s); await p.click('.tab[data-m=standard]');
await p.selectOption('#hv-together','unlikely'); await ok('No without basis is provisional', await prov()==='PROV');
await p.fill('#hv-togetherNote','Owner runs one or the other'); await ok('No with basis is final', await prov()==='final');
await p.fill('#list-hvCool input[data-k=va][data-i="0"]','12000'); await p.press('#list-hvCool input[data-k=va][data-i="0"]','Tab');
await ok('A/C change: provisional', await prov()==='PROV');
await p.selectOption('#hv-together','unlikely'); await ok('re-answered, old basis: still provisional, hint shown', await prov()==='PROV' && await p.isVisible('text=This basis was written for other equipment'));
await p.fill('#hv-togetherNote','Owner runs one or the other (confirmed)'); await ok('basis confirmed: final', await prov()==='final');
// Writer to import: invalid count, fingerprint
await p.click('.tab[data-m=optional]'); await p.fill('#hv-ctrlUnits','4xyz');
const tOpt=await total(); const f1=await xlsx('r10a.xlsx');
await load(f1); await p.click('.tab[data-m=optional]'); let a=await st();
await ok('Excel round trip keeps "4xyz" (no 40% discount)', a.hvac.ctrlUnits==='4xyz' && await total()===tOpt);
await ok('Excel round trip keeps the 120.6 answer and basis', a.hvac.together==='unlikely' && a.hvac.togetherNote==='Owner runs one or the other (confirmed)');
await p.click('.tab[data-m=standard]'); await ok('Excel round trip: provisional only for the 4xyz entry', (await p.evaluate(()=>document.querySelector('.provbox').innerText)).includes('4xyz'));
// Edited workbook: change A/C VA → asked again
const f2=await editWb(f1,SS+'dl/r10b.xlsx',ws=>{ ws.eachRow(row=>{ if(row.getCell(1).value==='hvcool') row.getCell(5).value=15000; }); });
await load(f2); await p.click('.tab[data-m=standard]'); a=await st();
await ok('Edited workbook (A/C VA changed): answer asked again', await prov()==='PROV' && (await p.evaluate(()=>document.body.innerText)).includes('answer it again'));
// Workbook with key rows deleted
const f3=await editWb(f1,SS+'dl/r10c.xlsx',ws=>{ ['hv.togetherKey','hv.noteKey','hv.ctrlKey'].forEach(id=>{ const r=findRow(ws,id); if(r) ws.spliceRows(r,1); }); });
await load(f3); await p.click('.tab[data-m=standard]'); a=await st();
await ok('Workbook without the equipment record: answer asked again', a.hvac.togetherKey==='!sheet' && await prov()==='PROV');
// Key rows hidden in the export
{ const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile(f1); const ws=wb.getWorksheet('Inputs'); const r=findRow(ws,'hv.togetherKey'); await ok('Equipment record row is hidden', r && ws.getRow(r).hidden===true); }
// EV PCS
s=await st(); s={...s,hvac:{heatSrc:{furnace:true},together:'yes'},evse:[{name:'EV 1',qty:1,va:11520,setpoint:7680},{name:'EV 2',qty:1,va:11520,setpoint:7680}]}; await setState(s); await p.click('.tab[data-m=standard]');
await p.selectOption('#evPcs','ctl'); await p.fill('#evDoc','Listed EVEMS, 32 A each'); await ok('overload question shown, unanswered provisional', await p.isVisible('#evOverload') && await prov()==='PROV');
await p.selectOption('#evOverload','yes'); await p.fill('#evOcpd','50'); await ok('two 32 A on 50 A: provisional, sum shown', await prov()==='PROV' && (await p.evaluate(()=>document.body.innerText)).includes('add up to 64 A'));
await p.fill('#evOcpd','80'); await ok('two 32 A on 80 A: final', await prov()==='final');
await p.fill('#evOcpd','50abc'); await ok('50abc provisional', await prov()==='PROV');
const f4=await xlsx('r10d.xlsx'); await load(f4); a=await st();
await ok('Excel keeps 50abc and overload answer', a.evOcpd==='50abc' && a.evOverload==='yes');
// heat pump separate cooling
s=await st(); s={...s,hvac:{heatSrc:{heatpump:true},together:'yes'},hvComp:[{name:'HP',qty:1,va:4500}],hvHeat:[],hvCool:[{name:'HP cooling',qty:1,va:4000}],evse:[]}; await setState(s); await p.click('.tab[data-m=standard]');
await ok('heat pump + cooling Yes: provisional, tick shown', await prov()==='PROV' && await p.isVisible('#hv-hpCoolSeparate'));
await p.check('#hv-hpCoolSeparate'); await ok('separate ticked: final', await prov()==='final');
// pre-round-10 key format restamped
s=await st(); s={...s,hvac:{heatSrc:{heatpump:true,furnace:false,storage:false,space:false},interlock:false,together:'interlock',togetherNote:'One t-stat'}}; s.hvac.togetherKey=await p.evaluate(s=>LC.legacyKeys(s).hv,s); await setState(s,true); await p.click('.tab[data-m=standard]'); a=await st();
await ok('old key format restamped, answer kept, final', a.hvac.together==='interlock' && a.hvac.togetherKey.startsWith('v2:') && await prov()==='final');
// Optional planning label
s=await st(); s={...s,hvac:{heatSrc:{furnace:true,storage:true},together:'yes'},hvComp:[],hvHeat:[{name:'F',qty:1,va:10000}],hvStore:[{name:'ETS',qty:1,va:8000}],hvCool:[{name:'AC',qty:1,va:9600}]}; await setState(s); await p.click('.tab[data-m=optional]');
const txt=await p.evaluate(()=>document.body.innerText);
await ok('Optional label planning estimate on screen', txt.includes('planning estimate, not one 120.82(C) option') && txt.includes('largest single 120.82(C) option is 9,600 VA'));
const f5=await xlsx('r10e.xlsx'); { const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile(f5); let hit=false; wb.eachSheet(ws=>ws.eachRow(r=>r.eachCell(c=>{ if(String(c.value).includes('planning estimate, not one 120.82(C) option')) hit=true; }))); await ok('Excel shows planning estimate label', hit); }
const [pd]=await Promise.all([p.waitForEvent('download'),p.click('#pdfBtn')]); const pf=SS+'dl/r10e.pdf'; await pd.saveAs(pf);
for (const w of [320,390]){ await p.setViewportSize({width:w,height:2600}); console.log(w,'overflow',await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)); }
console.log('errors',errs); await b.close(); process.exitCode=errs.length?1:0;})();
