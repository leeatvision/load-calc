const { chromium } = require('playwright');
// Usage: build the site (node scripts/build.mjs), then
//   LIBS=/path/to/node_modules node tests/round11-browser.cjs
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
const setRaw=async s=>{await p.evaluate(s=>localStorage.setItem(Object.keys(localStorage).find(k=>k.endsWith('-v1')),JSON.stringify({state:s,example:false})),s);await p.reload();};
const prov=()=>p.evaluate(()=>/PROVISIONAL/.test(document.querySelector('.plate').innerText)?'PROV':'final');
const reasons=()=>p.evaluate(()=>(document.querySelector('.provbox')||{}).innerText||'');
const total=()=>p.evaluate(()=>{const t=[...document.querySelectorAll('.ws tr')].map(r=>r.innerText.replace(/\s+/g,' ')); return t[t.length-1];});
const body=()=>p.evaluate(()=>document.body.innerText);
let fails=0; const ok=async(n,c)=>{console.log((c?'PASS ':'FAIL ')+n); if(!c){fails++; console.log('    ',(await reasons()).slice(0,300));}};
const xlsx=async name=>{const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#xlsBtn')]); const f=SS+'dl/'+name; await dl.saveAs(f); return f;};
const pdf=async name=>{const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#pdfBtn')]); const f=SS+'dl/'+name; await dl.saveAs(f); return f;};
const load=async (f,m='standard')=>{await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.setInputFiles('#fileIn',f); await p.waitForTimeout(1500); await p.click(`.tab[data-m=${m}]`);};
const editWb=async (f,out,fn)=>{const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile(f); fn(wb.getWorksheet('Inputs')); await wb.xlsx.writeFile(out); return out;};
const setId=(ws,id,v)=>ws.eachRow(row=>{ if(row.getCell(1).value===id) row.getCell(5).value=v; });
const clear=async()=>{ await p.click('#clrBtn'); await p.click('#clrBtn'); };
// 1. New job: unnamed placeholders don't count; naming one without a rating is provisional.
await clear(); await p.fill('#sqft','2000'); await p.click('.tab[data-m=standard]');
await ok('new job: placeholders unnamed, not "no rating"', !(await reasons()).includes('no rating') && await p.inputValue('#list-appliances input[data-k=name][data-i="0"]')==='');
await p.fill('#list-appliances input[data-k=name][data-i="0"]','Water heater');
await ok('named water heater with no rating: provisional', await prov()==='PROV' && (await reasons()).includes('Equipment with no rating: Water heater'));
await p.fill('#list-appliances input[data-k=va][data-i="0"]','4500'); await p.press('#list-appliances input[data-k=va][data-i="0"]','Tab');
// 2. AHJ and edition
await p.evaluate(()=>{ const d=document.getElementById('jobfields').closest('details'); if(d) d.open=true; }); await p.fill('#job-nec','2023'); await ok('AHJ enforces 2023: provisional', await prov()==='PROV' && (await reasons()).includes('NEC 2026'));
await p.fill('#job-nec','2026'); await p.fill('#job-ahj','Douglas County');
// 3. 120.6 flow
let s=await st(); s={...s,hvac:{heatSrc:{heatpump:false,furnace:true,storage:false,space:false},interlock:false},hvHeat:[{name:'Furnace',qty:1,va:10000}],hvCool:[{name:'AC',qty:1,va:9600}],hvAir:[],cooking:[],dryers:[]}; await setRaw(s); await p.click('.tab[data-m=standard]');
await p.selectOption('#hv-together','unlikely'); await p.fill('#hv-togetherNote','Owner finding: one or the other');
const T0=await total(); await ok('answered with basis: final', await prov()==='final');
const fx=await xlsx('r11a.xlsx'), fp=await pdf('r11a.pdf');
for (const f of [fx,fp]){ await load(f); await ok('untouched '+f.slice(-4)+' keeps total and final', await total()===T0 && await prov()==='final'); }
const fg=await editWb(fx,SS+'dl/r11b.xlsx',ws=>{ setId(ws,'hv.togetherKey','garbage'); setId(ws,'hv.noteKey','garbage'); });
await load(fg); await ok('garbled record: not confirmed, both counted', await prov()==='PROV' && await total()!==T0);
const fe=await editWb(fx,SS+'dl/r11c.xlsx',ws=>ws.eachRow(row=>{ if(row.getCell(1).value==='hvcool') row.getCell(5).value=12000; }));
await load(fe); await ok('A/C edited in the workbook: asked again', await prov()==='PROV' && (await body()).includes('answer it again'));
await load(fx); await p.selectOption('#hv-together','interlock');
await ok('switched to "interlock": old basis not reused, hint shown', await prov()==='PROV' && (await reasons()).includes('Record the basis') && await p.isVisible('text=another answer'));
const fx2=await xlsx('r11d.xlsx'), fp2=await pdf('r11d.pdf');
for (const f of [fx2,fp2]){ await load(f); await ok('stale basis stays stale after '+f.slice(-4), await prov()==='PROV' && (await reasons()).includes('Record the basis')); }
// 4. Old browser saves
s={...(await st())}; s.hvac={heatSrc:{heatpump:false,furnace:true,storage:false,space:false},interlock:false,together:'interlock',togetherNote:'One thermostat'}; delete s.v;
s.hvCool=[{name:'AC',qty:1,va:9600}]; s.hvHeat=[{name:'Furnace',qty:1,va:10000}];
s.hvac.togetherKey=await p.evaluate(s=>LC.legacyKeys(s).hv,s); await setRaw(s); await p.click('.tab[data-m=standard]');
await ok('old save, key matches: kept and final', await prov()==='final');
s.hvac.togetherKey=await p.evaluate(s=>LC.legacyKeys({...s,hvCool:[{va:7000}]}).hv,s); await setRaw(s); await p.click('.tab[data-m=standard]');
await ok('old save, key for other equipment: suggestion only, provisional', await prov()==='PROV' && await p.inputValue('#hv-together')==='interlock');
s.appliances=[{name:'Water heater',va:'',motor:false,v240:true}]; delete s.v; await setRaw(s);
await p.click('.tab[data-m=standard]'); await ok('old save: untouched "Water heater" placeholder stays a placeholder', await p.inputValue('#list-appliances input[data-k=name][data-i="0"]')==='' && !(await reasons()).includes('no rating'));
// 5. Heat pump + independent furnace
s=await st(); s={...s,hvac:{heatSrc:{heatpump:true,furnace:true,storage:false,space:false},interlock:false},hvComp:[{name:'HP',qty:1,va:4500}],hvCool:[{name:'HP cooling',qty:1,va:9600}],hvHeat:[{name:'Furnace',qty:1,va:10000}],appliances:[]}; await setRaw(s); await p.click('.tab[data-m=standard]');
await p.selectOption('#hv-together','interlock'); await p.fill('#hv-togetherNote','Heat pump cannot heat and cool at once');
await ok('heat pump + furnace "No": cooling + furnace counted', (await body()).includes('Cooling + electric furnace / strips (independent of the heat pump)') || (await body()).toLowerCase().includes('independent of the heat pump'));
console.log('   total', await total(), await prov());
// 6. EV
s=await st(); s={...s,hvac:{heatSrc:{heatpump:false,furnace:false,storage:false,space:false},interlock:false},hvComp:[],hvCool:[],hvHeat:[],evse:[{name:'EV 1',qty:1,va:11520,setpoint:7680},{name:'EV 2',qty:1,va:11520,setpoint:7680}]}; await setRaw(s); await p.click('.tab[data-m=standard]');
await p.selectOption('#evPcs','ctl'); await p.selectOption('#evOverload','yes'); await p.fill('#evOcpd','100');
await ok('setpoints not used until documented', (await body()).includes('EV setpoints are not used yet'));
await p.fill('#evDoc','Listed EVEMS model X, 32 A each'); const evT=await total();
await ok('documented: setpoints used, final', await prov()==='final' && !(await body()).includes('EV setpoints are not used yet'));
await p.fill('#list-evse input[data-k=setpoint][data-i="0"]','9600'); await p.press('#list-evse input[data-k=setpoint][data-i="0"]','Tab');
await ok('setpoint changed after documenting: nameplate, hint shown', await p.isVisible('#evDocStale') && (await body()).includes('Chargers are counted at nameplate until you edit'));
await p.fill('#list-evse input[data-k=setpoint][data-i="0"]','7680'); await p.press('#list-evse input[data-k=setpoint][data-i="0"]','Tab');
await ok('set back: documentation matches again', await total()===evT);
const fev=await xlsx('r11e.xlsx'); await load(fev); await ok('xlsx keeps the EV documentation and credit', await total()===evT && await prov()==='final');
const fev2=await editWb(fev,SS+'dl/r11f.xlsx',ws=>ws.eachRow(row=>{ if(row.getCell(1).value==='ev'&&row.getCell(3).value==='EV 2') row.getCell(10).value=11520; }));
await load(fev2); await ok('setpoint edited in the workbook: nameplate', await total()!==evT && (await body()).includes('Chargers are counted at nameplate until you edit'));
// 7. Existing keeps nameplate
await load(fev,'existing'); const ex=await body();
await ok('Existing: 120.7 alternative shown separately', ex.includes('120.7 alternative, for information only'));
// 8. Note 6 label, job fields in exports
await ok('Note 6 checkbox reworded', (await p.content()).includes('Show the Note 6 branch-circuit load'));
{ const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile(fx); let ahj=false; wb.eachSheet(ws=>ws.eachRow(r=>r.eachCell(c=>{ if(String(c.value).includes('Douglas County')) ahj=true; }))); await ok('AHJ in the Excel export', ahj); }
for (const w of [320,390,430]){ await p.setViewportSize({width:w,height:2600}); await p.selectOption('#evPcs','ctl'); console.log(w,'overflow',await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth));  }
console.log('fails',fails,'errors',errs); await b.close(); process.exitCode=fails||errs.length?1:0;})();
