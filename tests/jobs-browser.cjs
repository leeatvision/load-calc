const { chromium } = require('playwright');
// Saved load calcs (jobs.html and the calculator's job strip), end to end against a stand-in for Supabase.
// Usage: build the site (node scripts/build.mjs), then
//   LIBS=/path/to/node_modules node tests/jobs-browser.cjs
// LIBS must hold jspdf and jspdf-autotable (npm i jspdf jspdf-autotable); Playwright's Chromium must be installed.
// The built site is served from a local web server with a made-up database address (https://db.test); every request
// to it is answered here from memory, following supabase/migrations/20261224170000_loadcalc_jobs.sql. No real
// database, sign-in or Drive folder is touched. Screenshots go to a temporary folder.
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const L = (process.env.LIBS || path.join(__dirname, '..', 'node_modules')) + '/';
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-jobs-')) + '/';
const SITE = path.join(__dirname, '..', '_site');
const DB = 'https://db.test';
const MAP = { 'jspdf.umd.min.js': L + 'jspdf/dist/jspdf.umd.min.js', 'jspdf.plugin.autotable.min.js': L + 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js' };

// ---------- the built site, with the made-up database address filled in ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const file = path.join(SITE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(file);
  if (file.endsWith('.html')) body = body.toString()
    .replace(`<meta name="supabase-url" content="">`, `<meta name="supabase-url" content="${DB}">`)
    .replace(`<meta name="supabase-key" content="">`, `<meta name="supabase-key" content="test-key">`)
    .replace(`const SB_URL='';`, `const SB_URL='${DB}';`).replace(`const SB_KEY='';`, `const SB_KEY='test-key';`)
    .replace(`.test('')`, `.test('${DB}')`);
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(body);
});

// ---------- the stand-in database ----------
let n = 0;
const uid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
const db = {
  allowed: true, email: 'tester@example.com',
  builders: ['Acme Homes', 'Bravo Builders'],
  jobs: [{ id: uid(), builder: 'Acme Homes', name: '10 Oak Ct', active: true, drive_folder_id: 'f1', drive_todo: null, drive_error: null }],
  calcs: [], versions: [], calls: [],
};
const jobOf = (id) => db.jobs.find((j) => j.id === id);
const calcJson = (c) => ({ ...c, job: jobOf(c.drive_job_id).name, builder: jobOf(c.drive_job_id).builder, job_active: jobOf(c.drive_job_id).active });
const now = () => new Date(Date.now() + n * 1000).toISOString();
const RPC = {
  loadcalc_is_allowed: () => db.allowed,
  loadcalc_builders: () => db.builders,
  loadcalc_jobs: (a) => db.jobs.filter((j) => j.builder === a.p_builder && (j.active || j.id === a.p_keep)).sort((x, y) => x.name.localeCompare(y.name)),
  loadcalc_add_job: (a) => {
    const name = a.p_name.trim();
    if (!name) throw new Error("Type the job's name first.");
    const j = { id: uid(), builder: a.p_builder, name, active: true, drive_folder_id: null, drive_todo: 'create', drive_error: null };
    db.jobs.push(j); return j;
  },
  loadcalc_rename_job: (a) => Object.assign(jobOf(a.p_id), { name: a.p_name, drive_todo: 'rename' }),
  loadcalc_list: (a) => db.calcs.filter((c) => c.removed === !!a.p_removed).map(calcJson),
  loadcalc_get: (a) => { const c = db.calcs.find((x) => x.id === a.p_id); return { ...calcJson(c), state: db.versions.find((v) => v.id === c.latest_version).state }; },
  loadcalc_save: (a) => {
    let c, before = null;
    if (!a.p_calc) {
      c = { id: uid(), drive_job_id: a.p_job, name: a.p_name, latest_version: null, versions: 0, summary: {}, created_by: db.email,
        created_at: now(), saved_by: null, saved_at: null, removed: false };
      db.calcs.push(c);
    } else {
      c = db.calcs.find((x) => x.id === a.p_calc);
      if (c.latest_version && c.latest_version !== a.p_base) before = db.versions.find((v) => v.id === c.latest_version);
    }
    const v = { id: uid(), calc_id: c.id, saved_at: now(), saved_by: db.email, state: a.p_state, summary: a.p_summary || {}, note: a.p_note };
    db.versions.push(v);
    Object.assign(c, { latest_version: v.id, versions: c.versions + 1, summary: v.summary, saved_by: v.saved_by, saved_at: v.saved_at, removed: false });
    return { calc: calcJson(c), version: v.id, saved_at: v.saved_at, conflict: before && { saved_by: before.saved_by, saved_at: before.saved_at } };
  },
  loadcalc_edit: (a) => {
    const c = db.calcs.find((x) => x.id === a.p_id);
    if (a.p_name) c.name = a.p_name.trim();
    if (a.p_removed != null) c.removed = a.p_removed;
    return calcJson(c);
  },
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = () => [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: 'u1', email: db.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }), 'sig'].join('.');
const user = () => ({ id: 'u1', aud: 'authenticated', role: 'authenticated', email: db.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
async function answer(route) {
  const r = route.request(), u = new URL(r.url());
  const json = (status, body, extra = {}) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
  if (r.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS, body: '' });
  const body = r.postData() ? JSON.parse(r.postData()) : {};
  if (u.pathname === '/functions/v1/pin-auth') {
    db.calls.push('pin-auth');
    return body.pin === '246810' ? json(200, { access_token: token(), refresh_token: 'refresh' }) : json(401, { error: "That email and PIN don't match." });
  }
  if (u.pathname === '/auth/v1/user') return json(200, user());
  if (u.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS, body: '' });
  if (u.pathname === '/auth/v1/token') return json(200, { access_token: token(), refresh_token: 'refresh', expires_in: 3600, token_type: 'bearer', user: user() });
  const m = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (m) {
    db.calls.push(m[1]);
    if (!/^Bearer ey/.test(r.headers().authorization || '')) return json(401, { message: 'not signed in' });
    if (m[1] !== 'loadcalc_is_allowed' && !db.allowed) return json(403, { message: "This account isn't on the load calc's list." });
    try { return json(200, RPC[m[1]](body)); } catch (e) { return json(400, { message: e.message }); }
  }
  if (u.pathname === '/rest/v1/loadcalc_versions') {
    const id = (u.searchParams.get('calc_id') || u.searchParams.get('id') || '').replace(/^eq\./, '');
    const rows = db.versions.filter((v) => v.calc_id === id || v.id === id).sort((a, b) => b.saved_at.localeCompare(a.saved_at));
    return /object/.test(r.headers().accept || '') ? json(200, rows[0]) : json(200, rows);
  }
  if (u.pathname.startsWith('/rest/v1/loadcalc_catalog')) return json(200, []);
  return json(404, { message: 'not in the stand-in: ' + u.pathname });
}

let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else { fail++; console.log('FAIL', what); } };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const SITE_URL = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.route(/cdnjs\.cloudflare\.com/, (r) => { const f = Object.keys(MAP).find((k) => r.request().url().endsWith(k)); return f ? r.fulfill({ path: MAP[f], contentType: 'application/javascript' }) : r.abort(); });
  await ctx.route(/^https:\/\/db\.test\//, answer);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const text = (sel) => p.locator(sel).innerText();

  // 1. The calculator needs sign-in: it sends people to the Load calcs page, which signs them in.
  await p.goto(SITE_URL + 'index.html');
  await p.waitForURL(/jobs\.html/);
  await p.waitForSelector('form h1:text("Sign in")');
  ok(true, 'calculator without a session goes to sign-in');
  await p.fill('input[type=email]', 'Tester@Example.com'); await p.fill('input[type=password]', '111111'); await p.click('button.primary');
  await p.waitForSelector('.error');
  ok(/don't match/.test(await text('.error')), 'a wrong PIN is refused in plain words');
  await p.fill('input[type=password]', '246810'); await p.click('button.primary');
  await p.waitForURL(/index\.html$/);
  await p.waitForFunction(() => !document.documentElement.classList.contains('gate'));
  ok((await p.locator('#jbPath').innerText()) === 'Not saved to a job', 'after signing in, back to the calculator, not saved to a job yet');
  await p.click('#navCalcs');

  // 2. The list, empty, and the New load calc card (shared builders and jobs).
  await p.waitForSelector('.page-head h1:text("Load calcs")');
  ok(/No load calcs yet/.test(await text('.card-flush')), 'empty list says so');
  ok(!(await p.locator('#nav').isHidden()), 'menu shows once signed in');
  await p.screenshot({ path: OUT + 'jobs-empty-desktop.png' });
  const form = p.locator('form.card');
  await form.locator('select').first().selectOption('Acme Homes');
  await p.waitForFunction(() => [...document.querySelectorAll('.job-picker option')].some((o) => o.textContent === '10 Oak Ct'));
  await p.locator('.job-picker select').selectOption('__new');
  await p.fill('.job-edit input', '123 Main St');
  await p.click('.job-edit button:text("Add job")');
  await p.waitForFunction(() => document.querySelector('.job-picker select').selectedOptions[0]?.textContent === '123 Main St');
  ok(/folder will be made within 5 minutes/.test(await text('.job-picker')), 'a new job says its Drive folder comes within 5 minutes');
  await form.locator('input[type=text]').last().fill('As designed');
  await p.click('form.card button.primary');

  // 3. The calculator makes the calc, saves its first version and shows it.
  await p.waitForURL(/index\.html#calc=/);
  await p.waitForFunction(() => /Saved/.test(document.getElementById('jbState').textContent));
  ok((await text('#jbPath')) === 'Acme Homes › 123 Main St', 'strip names builder and job');
  ok((await text('#jbName')) === 'As designed', 'strip names the calc');
  ok(db.calcs.length === 1 && db.versions.length === 1, 'one calc, one version stored');
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('-v1')))).state);
  ok(st.job.address === '123 Main St' && st.job.customer === 'Acme Homes', 'job and builder fill the blank job fields');
  ok(await p.locator('#jbSave').isDisabled(), 'Save is off with nothing changed');
  ok(await p.locator('#lcnav').isVisible() && /tester@example\.com/.test(await text('#lcnav')), 'the calculator shows the side menu on a computer');
  ok(!(await p.locator('#jbBack').isVisible()), 'with the menu showing, the strip leaves out its own Load calcs link');
  ok(await p.evaluate(() => document.querySelector('.wrap').getBoundingClientRect().left >= 224), 'the page sits beside the menu, not under it');
  await p.screenshot({ path: OUT + 'calc-menu-desktop.png' });

  // 4. A change, then Save: a second version with the result for the list.
  await p.fill('#sqft', '2400'); await p.locator('#sqft').blur();
  await p.waitForFunction(() => document.getElementById('jbState').textContent === 'Unsaved changes');
  ok(await p.locator('#jbSave').isEnabled(), 'Save is on after a change');
  await p.click('#jbSave');
  await p.waitForFunction(() => /^Saved/.test(document.getElementById('jbState').textContent));
  ok(db.versions.length === 2 && db.calcs[0].summary.service >= 100, 'second version saved with its service size');
  ok(db.versions[1].state.sqft == 2400 || db.versions[1].state.sqft === '2400', 'saved input has the new floor area');

  // 5. Reloading keeps the calc open and clean; History lists both saves; an older save opens and saves as newest.
  await p.reload();
  await p.waitForFunction(() => /^Saved/.test(document.getElementById('jbState').textContent));
  ok((await p.inputValue('#sqft')).replace(/,/g, '') === '2400', 'reload keeps the saved input');
  await p.click('#jbMore');
  await p.waitForSelector('#jbHist li button[data-ver]');
  ok((await p.locator('#jbHist li').count()) === 2, 'History lists both saves');
  await p.click('#jbHist li button[data-ver]');
  await p.waitForFunction(() => /Showing the save from/.test(document.getElementById('jbNote').textContent));
  ok((await p.inputValue('#sqft')) === '', 'the older save opens');
  await p.click('#jbSave');
  await p.waitForFunction(() => /^Saved/.test(document.getElementById('jbState').textContent));
  ok(db.versions.length === 3, 'saving an older save adds a version, nothing is overwritten');

  // 6. Rename, and someone else saving in between.
  await p.fill('#jbRename', 'As designed, rev 1'); await p.click('#jbRenameBtn');
  await p.waitForFunction(() => document.getElementById('jbName').textContent === 'As designed, rev 1');
  ok(db.calcs[0].name === 'As designed, rev 1', 'rename stored');
  RPC.loadcalc_save({ p_calc: db.calcs[0].id, p_state: { ...db.versions[2].state }, p_summary: db.calcs[0].summary });   // another device
  db.versions[3].saved_by = 'felicia@example.com';
  await p.fill('#sqft', '3000'); await p.locator('#sqft').blur();
  await p.click('#jbSave');
  await p.waitForFunction(() => /also saved this calc/.test(document.getElementById('jbNote').textContent));
  ok(/^felicia also saved/.test(await text('#jbNote')) && db.versions.length === 5, 'a save in between is reported and both are kept');

  // 7. Unsaved changes stay on the device; opening another calc saves them first.
  await p.fill('#sqft', '3100'); await p.locator('#sqft').blur();
  await p.reload();
  await p.waitForFunction(() => document.getElementById('jbState').textContent === 'Unsaved changes');
  ok((await p.inputValue('#sqft')).replace(/,/g, '') === '3100', 'unsaved changes survive a reload');
  const other = RPC.loadcalc_save({ p_job: db.jobs[0].id, p_name: 'Other calc', p_state: { ...db.versions[0].state }, p_summary: {} }).calc.id;
  await p.goto(SITE_URL + 'index.html#calc=' + other);
  await p.waitForFunction(() => document.getElementById('jbName').textContent === 'Other calc');
  const first = db.calcs[0];
  ok(db.versions.filter((v) => v.calc_id === first.id).length === 6 && /automatically/.test(db.versions.find((v) => v.id === first.latest_version).note || ''),
    'switching calcs saved the unsaved changes first');

  // 8. The list: rows, search, filters, and a calc taken off the list.
  await p.goto(SITE_URL + 'jobs.html');
  await p.waitForSelector('ul.job-list li');
  ok((await p.locator('ul.job-list li').count()) === 2, 'list shows both calcs');
  ok(/Acme Homes · 123 Main St/.test(await text('ul.job-list')), 'rows show builder and job');
  // the first calc's inputs leave questions open, so it shows "provisional"; "Other calc" was planted with no result
  ok((await p.locator('ul.job-list .pill.warn:text("provisional")').count()) === 1 && (await p.locator('ul.job-list .pill:text("no result")').count()) === 1,
    'rows show "provisional", or "no result" for a calc saved without one');
  await p.fill('.tl-search input', 'main st');
  ok((await p.locator('ul.job-list li').count()) === 1, 'search narrows the list');
  await p.fill('.tl-search input', 'nothing like this');
  ok(/No load calcs match/.test(await text('.tl-foot')), 'no match says so');
  await p.click('button:text("Clear all")');
  RPC.loadcalc_edit({ p_id: other, p_removed: true });
  await p.reload(); await p.waitForSelector('ul.job-list li');
  ok((await p.locator('ul.job-list li').count()) === 1, 'a calc taken off the list is hidden');
  await p.click('button:text("More filters")');
  await p.locator('.tl-field', { hasText: 'List' }).locator('select').selectOption('removed');
  ok((await p.locator('ul.job-list li').count()) === 1 && /taken off the list/.test(await text('ul.job-list')), 'More filters shows calcs taken off the list');
  await p.screenshot({ path: OUT + 'jobs-list-desktop.png' });

  // 9. "Save to a job…" from an unsaved calculation starts a calc from its inputs.
  await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.endsWith('-v1')); const o = JSON.parse(localStorage.getItem(k)); o.calc = null; o.state.sqft = '1800'; localStorage.setItem(k, JSON.stringify(o)); });
  await p.goto(SITE_URL + 'index.html');
  await p.waitForFunction(() => document.getElementById('jbSave').textContent === 'Save to a job…');
  await p.click('#jbSave');
  await p.waitForURL(/jobs\.html\?start=current/);
  await p.waitForSelector('form.card');
  ok((await p.locator('form.card select').last().inputValue()) === 'current', '"What\'s in the calculator now" is picked');
  await p.locator('form.card select').first().selectOption('Acme Homes');
  await p.waitForFunction(() => [...document.querySelectorAll('.job-picker option')].some((o) => o.textContent === '10 Oak Ct'));
  await p.waitForFunction(() => [...document.querySelectorAll('.job-picker option')].some((o) => o.textContent === '123 Main St'));
  await p.locator('.job-picker select').selectOption({ label: '123 Main St' });
  await p.waitForFunction(() => /Already on this job/.test(document.querySelector('form.card').innerText));
  ok(true, 'the form lists the calcs already on the job');
  await p.click('form.card button.primary');
  await p.waitForURL(/index\.html#calc=/);
  await p.waitForFunction(() => /Saved/.test(document.getElementById('jbState').textContent));
  ok((await p.inputValue('#sqft')).replace(/,/g, '') === '1800' && db.calcs.length === 3, 'the new calc starts from the calculator\'s inputs');

  // 10. Phone look, then sign out and someone not on the list.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: OUT + 'calc-strip-phone.png' });
  ok(await p.locator('#lcbar').isVisible() && !(await p.locator('#jbBack').isVisible()), 'on a phone: the header bar, as in the takeoff app');
  ok(await p.evaluate(() => { const n = document.getElementById('lcnav').getBoundingClientRect(), m = document.getElementById('mbar').getBoundingClientRect();
    return n.bottom === innerHeight && n.height < 80 && Math.abs(m.bottom - n.top) < 1; }), 'on a phone: tabs along the bottom, the result bar just above them');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(200);
  ok(await p.evaluate(() => { const last = [...document.querySelectorAll('.wrap > *')].filter((e) => e.offsetHeight).pop().getBoundingClientRect();
    return last.bottom <= document.getElementById('mbar').getBoundingClientRect().top + 1; }), 'on a phone: the end of the page clears the result bar and tabs');
  await p.screenshot({ path: OUT + 'calc-bottom-phone.png' }); await p.evaluate(() => window.scrollTo(0, 0));
  await p.goto(SITE_URL + 'jobs.html'); await p.waitForSelector('ul.job-list li');
  await p.screenshot({ path: OUT + 'jobs-list-phone.png' });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling on a phone');
  ok(await p.evaluate(() => document.querySelector('form.card').getBoundingClientRect().top < document.querySelector('.card-flush').getBoundingClientRect().top),
    'on a phone, New load calc comes before the list, as New takeoff does');
  await p.setViewportSize({ width: 1280, height: 1000 });
  await p.goto(SITE_URL + 'index.html#calc=' + first.id);
  await p.waitForFunction(() => /^Saved/.test(document.getElementById('jbState').textContent));
  await p.click('#navOut'); await p.waitForURL(/jobs\.html/); await p.waitForSelector('form h1:text("Sign in")');
  ok(true, "the calculator's menu signs out");
  await p.goto(SITE_URL + 'index.html#calc=' + first.id);
  await p.waitForURL(/jobs\.html/);
  ok(true, 'signed out, the calculator goes back to sign-in');
  db.allowed = false;
  await p.fill('input[type=email]', 'someone@example.com'); await p.fill('input[type=password]', '246810'); await p.click('button.primary');
  await p.waitForSelector('h1:text("Not on the list")');
  ok(true, 'someone not on the list is told so');
  await p.goto(SITE_URL + 'index.html');
  await p.waitForURL(/jobs\.html/);
  ok(true, 'and the calculator sends them back');

  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close(); server.close();
  console.log(`${pass}/${pass + fail} passed${fail ? `, ${fail} failed` : ''}. Screenshots: ${OUT}`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); server.close(); process.exit(1); });
