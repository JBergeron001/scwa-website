#!/usr/bin/env node
// Mid-America Watershed.Org site diagnostics.
// Run by .github/workflows/site-diagnostics.yml every morning and after every upload.
// Writes a plain-language report (report.md) and exits with code 1 if anything is broken.
//
// Safe by design: it only READS from the live site. Course walkthroughs use a fake login
// and fake database (mock.js), so no real student, enrollment, payment or result is touched.

const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const { attach, makeDB, UID } = require('./mock');

const ROOT = path.resolve(__dirname, '../..');
const SITE = process.env.SITE_URL || 'https://www.midamericawatershed.org';
const WAIT_FOR_DEPLOY = process.env.WAIT_FOR_DEPLOY === '1';
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ---------------------------------------------------------------- results
const results = [];
function record(area, check, status, detail = '') {
  results.push({ area, check, status, detail });
  const icon = status === 'pass' ? 'PASS' : status === 'warn' ? 'WARN' : 'FAIL';
  console.log(`[${icon}] ${area} | ${check}${detail ? ' - ' + detail : ''}`);
}
async function section(area, check, fn) {
  try { await fn(); } catch (e) { record(area, check, 'fail', 'check itself crashed: ' + (e.message || e).toString().slice(0, 200)); }
}
async function get(url, opts = {}, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(url, { ...opts, signal: ctl.signal, headers: { 'user-agent': 'MidAmericaWatershed-diagnostics', ...(opts.headers || {}) } });
      clearTimeout(t); return r;
    } catch (e) { if (i === tries - 1) throw e; await new Promise(r => setTimeout(r, 2000 * (i + 1))); }
  }
}
async function pool(items, n, fn) {
  let i = 0; await Promise.all([...Array(n)].map(async () => { while (i < items.length) { const it = items[i++]; await fn(it); } }));
}

// ---------------------------------------------------------------- facts read from the site's own code
const htmlPages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).sort();
const viewer = read('viewer.html');
const SUPABASE_URL = (viewer.match(/SUPABASE_URL\s*=\s*['"]([^'"]+)/) || [])[1];
const SUPABASE_KEY = (viewer.match(/SUPABASE_(?:ANON_)?KEY\s*=\s*['"]([^'"]+)/) || [])[1];

function courseModules() {
  // { 1: [{start,end}...], 2: [...] } from COURSE_MODULES in viewer.html
  const block = viewer.slice(viewer.indexOf('const COURSE_MODULES'));
  const out = {}; let cert = null;
  for (const line of block.split('\n')) {
    const c = line.match(/^\s*(\d)\s*:\s*\[/); if (c) cert = +c[1];
    const m = line.match(/start:\s*(\d+),\s*end:\s*(\d+)/);
    if (m && cert) (out[cert] = out[cert] || []).push({ start: +m[1], end: +m[2] });
    if (/^\};/.test(line)) break;
  }
  return out;
}
const MODULES = courseModules();
const quizBank = JSON.parse(read('quiz.html').match(/const QUIZ_BANK = (\{.*?\});\n/s)[1]);

// ================================================================= 1. LIVE SITE
async function liveSite() {
  const A = 'Live website';
  await section(A, 'Every page is online and up to date', async () => {
    const deadline = Date.now() + (WAIT_FOR_DEPLOY ? 10 * 60 * 1000 : 0);
    let down = [], stale = [];
    do {
      down = []; stale = [];
      await pool(htmlPages, 6, async (p) => {
        try {
          const r = await get(`${SITE}/${p}?diag=${Date.now()}`, { cache: 'no-store' });
          if (r.status !== 200) return down.push(`${p} (${r.status})`);
          const live = await r.text();
          if (live.trim() !== read(p).trim()) stale.push(p);
        } catch (e) { down.push(`${p} (${e.message})`); }
      });
      if (!stale.length && !down.length) break;
      if (Date.now() < deadline) await new Promise(r => setTimeout(r, 30000));
    } while (Date.now() < deadline);
    if (down.length) record(A, 'Every page is online', 'fail', 'not loading: ' + down.join(', '));
    else record(A, 'Every page is online', 'pass', `${htmlPages.length} pages load`);
    if (stale.length) record(A, 'Live site matches GitHub', 'warn', 'live copy is older than GitHub for: ' + stale.join(', ') + ' (normal for a few minutes after an upload)');
    else if (!down.length) record(A, 'Live site matches GitHub', 'pass', 'the newest upload is what visitors see');
  });

  await section(A, 'Supporting files', async () => {
    const files = ['css/style.css', 'logo.gif', 'cert1_text.json'];
    const bad = [];
    for (const f of files) { const r = await get(`${SITE}/${f}`); if (r.status !== 200) bad.push(`${f} (${r.status})`); }
    record(A, 'Style sheet, logo and narration files', bad.length ? 'fail' : 'pass', bad.length ? 'missing: ' + bad.join(', ') : 'all present');
  });

  await section(A, 'Public pages run without errors in a real browser', async () => {
    const browser = await chromium.launch();
    const problems = [];
    for (const p of ['index.html', 'certifications.html', 'about.html', 'contact.html', 'register.html', 'login.html', 'resources.html']) {
      const pg = await browser.newPage(); const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      try { await pg.goto(`${SITE}/${p}`, { waitUntil: 'load', timeout: 45000 }); await pg.waitForTimeout(1500); }
      catch (e) { errs.push('did not finish loading'); }
      if (errs.length) problems.push(`${p}: ${errs[0].slice(0, 120)}`);
      await pg.close();
    }
    // Course pages must send logged-out visitors to the login page
    for (const p of ['dashboard.html', 'viewer.html?cert=1', 'quiz.html?cert=1&module=1', 'exam.html?cert=1']) {
      const pg = await browser.newPage();
      try { await pg.goto(`${SITE}/${p}`, { timeout: 45000 }); await pg.waitForTimeout(3000); if (!/login\.html/.test(pg.url())) problems.push(`${p} did not send a logged-out visitor to login`); }
      catch (e) { problems.push(`${p}: did not load`); }
      await pg.close();
    }
    await browser.close();
    record(A, 'Public pages run without errors; course pages require login', problems.length ? 'fail' : 'pass', problems.join('; ') || 'no script errors; logged-out visitors are sent to login');
  });
}

// ================================================================= 2. SLIDES
async function slides() {
  const A = 'Course slides';
  await section(A, 'Every slide image loads', async () => {
    const ids = [];
    for (const c of Object.keys(MODULES)) { const last = Math.max(...MODULES[c].map(m => m.end)); for (let i = 1; i <= last; i++) ids.push(`C${c}_${i}`); }
    const missing = [];
    await pool(ids, 24, async (id) => {
      try {
        const r = await get(`https://res.cloudinary.com/db1tgrb8g/image/upload/${id}.jpg`, { method: 'HEAD' });
        if (r.status !== 200) missing.push(`${id} (${r.status})`);
      } catch (e) { missing.push(`${id} (no answer)`); }
    });
    record(A, 'Every slide image loads', missing.length ? 'fail' : 'pass',
      missing.length ? `${missing.length} of ${ids.length} missing: ${missing.slice(0, 25).join(', ')}${missing.length > 25 ? ' ...' : ''}` : `all ${ids.length} slides load`);
  });
  await section(A, 'Module slide ranges are continuous', async () => {
    const bad = [];
    for (const [c, mods] of Object.entries(MODULES)) mods.forEach((m, i) => {
      if (i === 0 && m.start !== 1) bad.push(`Cert ${c} module 1 starts at ${m.start}`);
      if (i > 0 && m.start !== mods[i - 1].end + 1) bad.push(`Cert ${c} module ${i + 1} starts at ${m.start}, expected ${mods[i - 1].end + 1}`);
      if (m.end < m.start) bad.push(`Cert ${c} module ${i + 1} ends before it starts`);
    });
    record(A, 'Module slide ranges are continuous (no gaps or overlaps)', bad.length ? 'fail' : 'pass', bad.join('; ') || 'no gaps or overlaps');
  });
}

// ================================================================= 3. PAYMENTS
async function payments() {
  const A = 'Payments';
  await section(A, 'Checkout links', async () => {
    const links = [...new Set(read('enroll.html').match(/https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+/g) || [])];
    const bad = [];
    for (const l of links) { try { const r = await get(l, { redirect: 'follow' }); if (r.status !== 200) bad.push(`${l} (${r.status})`); } catch (e) { bad.push(`${l} (no answer)`); } }
    record(A, 'Stripe checkout links open', bad.length ? 'fail' : (links.length < 5 ? 'warn' : 'pass'),
      bad.length ? 'not working: ' + bad.join(', ') : `${links.length} checkout links open` + (links.length < 5 ? ' (expected 5)' : ''));
  });
  await section(A, 'Payment webhook', async () => {
    // An unsigned request must be refused (400). 404 = the function is gone; 5xx = it is crashing.
    const r = await get(`${SUPABASE_URL}/functions/v1/stripe-webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }, 2);
    const ok = r.status === 400 || r.status === 401;
    record(A, 'Payment webhook is running and rejects fake requests', ok ? 'pass' : 'fail',
      ok ? `answered ${r.status} to an unsigned request, as it should` : `answered ${r.status} - ${r.status === 404 ? 'the webhook function is missing, so paid customers will not be unlocked' : 'the webhook may be crashing; check Supabase function logs and Stripe event deliveries'}`);
  });
}

// ================================================================= 4. DATABASE & PRIVACY
async function database() {
  const A = 'Database & privacy';
  await section(A, 'Login service', async () => {
    const r = await get(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_KEY } });
    record(A, 'Login service is up', r.status === 200 ? 'pass' : 'fail', `status ${r.status}`);
  });
  await section(A, 'Logged-out visitors see no records', async () => {
    const tables = new Set();
    for (const p of htmlPages) for (const m of read(p).matchAll(/\.from\(\s*['"](\w+)['"]\s*\)/g)) tables.add(m[1]);
    const exposed = [];
    for (const t of tables) {
      const r = await get(`${SUPABASE_URL}/rest/v1/${t}?select=*&limit=0`, { headers: { apikey: SUPABASE_KEY, Prefer: 'count=exact' } });
      if (r.status === 200) { const n = +((r.headers.get('content-range') || '').split('/')[1] || 0); if (n > 0) exposed.push(`${t} (${n} rows)`); }
    }
    record(A, 'Logged-out visitors cannot see any student records', exposed.length ? 'fail' : 'pass',
      exposed.length ? 'PRIVACY: visible without login: ' + exposed.join(', ') : `checked ${tables.size} tables - nothing visible without login`);
  });
}

// ================================================================= 5. CODE HEALTH
async function codeHealth() {
  const A = 'Site code';
  await section(A, 'Links', async () => {
    const all = new Set(); (function walk(d) { for (const f of fs.readdirSync(path.join(ROOT, d))) { if (['.git', 'node_modules'].includes(f)) continue; const p = path.join(d, f); fs.statSync(path.join(ROOT, p)).isDirectory() ? walk(p) : all.add(p.replace(/\\/g, '/')); } })('');
    const broken = [];
    for (const p of htmlPages) {
      const s = read(p);
      const refs = [...s.matchAll(/(?:href|src)\s*=\s*["']([^"'#?]+)/g)].map(m => m[1])
        .concat([...s.matchAll(/["'`]([a-z0-9_-]+\.html)/g)].map(m => m[1]));
      for (let r of refs) {
        if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/|\$|\{)/.test(r) || r.includes('${')) continue;
        r = r.replace(/^\.?\//, '');
        if (r && !all.has(r)) broken.push(`${p} -> ${r}`);
      }
    }
    record(A, 'No broken links between pages', broken.length ? 'fail' : 'pass', broken.length ? [...new Set(broken)].slice(0, 15).join(', ') : 'all internal links point to real files');
  });
  await section(A, 'Module counts agree everywhere', async () => {
    const viewerCounts = Object.fromEntries(Object.entries(MODULES).map(([c, m]) => [c, m.length]));
    const examCounts = JSON.parse(read('exam.html').match(/MODULE_COUNTS\s*=\s*(\{[^}]+\})/)[1].replace(/(\d+)\s*:/g, '"$1":'));
    const quizCounts = {}; for (const k of Object.keys(quizBank)) { const c = k.split('-')[0]; quizCounts[c] = (quizCounts[c] || 0) + 1; }
    const bad = [];
    for (const c of ['1', '2', '3', '4']) {
      const v = viewerCounts[c], e = examCounts[c], q = quizCounts[c];
      if (!(v === e && e === q)) bad.push(`Cert ${c}: slides have ${v} modules, exam expects ${e}, quizzes exist for ${q}`);
    }
    record(A, 'Number of modules matches across slides, quizzes and exam', bad.length ? 'fail' : 'pass', bad.join('; ') || 'Certs 1-4: ' + ['1', '2', '3', '4'].map(c => viewerCounts[c]).join(' / ') + ' modules');
  });
  await section(A, 'Quiz questions', async () => {
    const bad = []; let total = 0;
    for (const [k, v] of Object.entries(quizBank)) {
      const qs = v.questions || []; total += qs.length;
      if (qs.length < 10) bad.push(`${k} has only ${qs.length} questions`);
      qs.forEach((q, i) => {
        if (!Array.isArray(q.options) || q.options.length < 2) bad.push(`${k} Q${i + 1} has no options`);
        // Answer keys live in the database and are graded by submit_quiz. If one
        // ever reappears in the page, a student could read it from the source.
        if ('answer' in q) bad.push(`${k} Q${i + 1} has its answer in the page source`);
      });
    }
    record(A, 'Every module quiz is complete and answers kept on the server', bad.length ? 'fail' : 'pass', bad.slice(0, 10).join('; ') || `${total} questions across ${Object.keys(quizBank).length} quizzes; no answer keys in the page`);
  });
  await section(A, 'Final exams', async () => {
    const bank = JSON.parse(read('exam.html').match(/const FINAL_EXAM_BANK = (\{.*?\});\n/s)[1]);
    const bad = [];
    for (const c of ['1', '2', '3', '4']) {
      const qs = bank[c] || [];
      if (qs.length < 100) bad.push(`Cert ${c} exam has ${qs.length} questions`);
      if (qs.some(q => 'answer' in q)) bad.push(`Cert ${c} exam answers are visible in the page source`);
    }
    record(A, 'Final exams complete and answers kept on the server', bad.length ? 'fail' : 'pass', bad.join('; ') || 'all 4 exams have 100+ questions; no answer keys in the page');
  });
}

// ================================================================= 6. STUDENT WALKTHROUGH (fake login, fake database)
function serve() {
  return new Promise(res => {
    const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
    const srv = http.createServer((req, resp) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { resp.writeHead(404); return resp.end(); }
      resp.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(resp);
    }).listen(0, () => res(srv));
  });
}

async function walkthrough() {
  const A = 'Student walkthrough';
  const srv = await serve(); const BASE = `http://localhost:${srv.address().port}`;
  const browser = await chromium.launch();
  const enr = (n, o = {}) => ({ user_id: UID, cert_number: n, cert_status: 'in_progress', purchase_type: 'individual', exam_attempts_used: 0, ...o });
  const passedMods = (c, k) => [...Array(k)].map((_, i) => ({ user_id: UID, cert_number: c, module_number: i + 1, quiz_passed: true, status: 'passed' }));
  async function open(url, db, { size = [1366, 768], rpc } = {}) {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await attach(pg, db, { rpc });
    await pg.goto(BASE + '/' + url); await pg.waitForTimeout(2200);
    return { pg, ctx, errs };
  }
  const text = pg => pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));

  await section(A, 'Course pages load', async () => {
    const bad = [];
    const db = () => makeDB({ cert_enrollments: [enr(1)] });
    for (const u of ['dashboard.html', 'enroll.html', 'viewer.html?cert=1', 'quiz.html?cert=1&module=1', 'certificate.html?cert=1', 'renewal.html']) {
      const { ctx, errs } = await open(u, db()); if (errs.length) bad.push(`${u}: ${errs[0].slice(0, 100)}`); await ctx.close();
    }
    record(A, 'Logged-in course pages run without script errors', bad.length ? 'fail' : 'pass', bad.join('; ') || 'dashboard, enroll, slides, quiz, certificate and renewal pages');
  });

  await section(A, 'Saved place and progress', async () => {
    const db = makeDB({ cert_enrollments: [enr(1)], module_progress: [
      { user_id: UID, cert_number: 1, module_number: 1, quiz_passed: true, status: 'passed', current_slide: 0 },
      { user_id: UID, cert_number: 1, module_number: 2, quiz_passed: false, status: 'in_progress', current_slide: 11 }] });
    const { pg, ctx, errs } = await open('viewer.html?cert=1', db);
    const resumed = await pg.textContent('#moduleProgress');
    const locks = await pg.$$eval('.module-btn', b => b.map(x => x.disabled));
    for (let i = 0; i < 3; i++) { await pg.click('#nextBtn'); await pg.waitForTimeout(150); }
    await pg.waitForTimeout(3500);
    const saved = db.module_progress.find(m => m.module_number === 2)?.current_slide;
    await pg.goto(BASE + '/viewer.html?cert=1&module=5'); await pg.waitForTimeout(2200);
    const skip = await pg.textContent('#slideNum');
    await ctx.close();
    const bad = [];
    if (!/^12 of /.test(resumed)) bad.push(`student did not resume at saved slide 12 (showed "${resumed}")`);
    if (saved !== 14) bad.push(`moving forward did not save progress (saved slide ${saved}, expected 14)`);
    if (!(locks[0] === false && locks[1] === false && locks.slice(2).every(Boolean))) bad.push('module locks are wrong');
    if (!/Module 2 of/.test(skip)) bad.push('typing a locked module into the address bar was not blocked');
    if (errs.length) bad.push('script error: ' + errs[0]);
    record(A, 'Students resume where they left off; progress saves; locked modules stay locked', bad.length ? 'fail' : 'pass', bad.join('; ') || 'resume, save and module locks all work');
  });

  await section(A, 'Slides fit the screen', async () => {
    const sizes = [];
    for (const z of [100, 125, 150, 175, 200]) sizes.push([`laptop at ${z}% zoom/scaling`, Math.round(1366 * 100 / z), Math.round(657 * 100 / z)]);
    sizes.push(['large monitor', 1920, 969], ['tablet', 768, 1024], ['tablet sideways', 1024, 768], ['phone', 390, 844], ['phone sideways', 844, 390], ['small phone', 360, 640]);
    const bad = [];
    for (const [name, w, h] of sizes) for (const fs_ of [false, true]) {
      const { pg, ctx } = await open('viewer.html?cert=1', makeDB({ cert_enrollments: [enr(1)] }), { size: [w, h] });
      if (fs_) { await pg.evaluate(() => { try { applyCustomFullscreen(document.querySelector('.slide-area')); } catch (e) {} }); await pg.waitForTimeout(300); }
      const issues = await pg.evaluate(() => {
        const g = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
        const vw = innerWidth, vh = innerHeight, win = g('.slide-window'), nb = g('#nextBtn'), out = [];
        if (!win || win.width < 50) return ['slide not shown'];
        if (win.bottom > vh + 1 || win.top < -1) out.push('slide runs off the screen');
        if (win.right > vw + 1 || win.left < -1) out.push('slide runs off the side');
        if (nb && nb.bottom > vh + 1) out.push('Next button below the screen');
        if (document.documentElement.scrollWidth > vw + 1) out.push('page scrolls sideways');
        return out;
      });
      if (issues.length) bad.push(`${name}${fs_ ? ' (full screen)' : ''}: ${issues.join(', ')}`);
      await ctx.close();
    }
    record(A, 'Whole slide and Next button fit on screen at every zoom, scaling and screen size', bad.length ? 'fail' : 'pass', bad.join('; ') || `${sizes.length * 2} screen setups checked (zoom 100-200%, tablets, phones, full screen)`);
  });

  await section(A, 'Module quizzes', async () => {
    const qs = quizBank['1-1'].questions; const bad = [];
    for (const [label, score, expectPass] of [['below 80%', 70, false], ['exactly 80%', 80, true]]) {
      const db = makeDB({ cert_enrollments: [enr(1)] });
      let sent = null;
      const { pg, ctx, errs } = await open('quiz.html?cert=1&module=1', db, {
        rpc: {
          // Stands in for submit_quiz, which grades on the server and records the
          // pass. The page must never decide this for itself.
          submit_quiz: (b, d) => {
            sent = b;
            if (expectPass) {
              d.module_progress = d.module_progress || [];
              const row = d.module_progress.find(m => m.cert_number === 1 && m.module_number === 1);
              if (row) { row.quiz_passed = true; row.quiz_score = score; }
              else d.module_progress.push({ cert_number: 1, module_number: 1, quiz_passed: true, quiz_score: score });
            }
            return { score, passed: expectPass, correct: Math.round(score / 10), already_passed: false };
          }
        }
      });
      for (let i = 0; i < qs.length; i++) await pg.click(`#opt-${i}-0`);
      await pg.click('#submitBtn'); await pg.waitForTimeout(2500);
      const t = await text(pg);
      const row = db.module_progress.find(m => m.cert_number === 1 && m.module_number === 1);
      const passed = !!(row && row.quiz_passed);
      if (!sent) bad.push(`${label}: the page never asked the server to grade it`);
      else if (!Array.isArray(sent.p_answers) || sent.p_answers.length !== qs.length) bad.push(`${label}: the page sent ${sent && sent.p_answers ? sent.p_answers.length : 'no'} answers instead of ${qs.length}`);
      if (passed !== expectPass) bad.push(`${label}: recorded as ${passed ? 'passed' : 'not passed'}`);
      if (expectPass && !/Passed/i.test(t)) bad.push(`${label}: student did not see a pass result`);
      if (!expectPass && !/80%/.test(t)) bad.push(`${label}: student was not told 80% is needed`);
      if (errs.length) bad.push('script error: ' + errs[0]);
      await ctx.close();
    }
    record(A, 'Quizzes are graded on the server, fail below 80% and pass at 80%', bad.length ? 'fail' : 'pass', bad.join('; ') || 'answers are sent to the server; 70% fails with feedback; 80% passes and is saved');
  });

  await section(A, 'Final exam rules', async () => {
    const bad = [];
    // not all quizzes passed -> sent back to slides
    let o = await open('exam.html?cert=1', makeDB({ cert_enrollments: [enr(1)] }));
    if (!/viewer\.html/.test(o.pg.url())) bad.push('exam opened before all module quizzes were passed'); await o.ctx.close();
    // eligible -> exam starts and submits to the server for grading
    let graded = null;
    o = await open('exam.html?cert=1', makeDB({ cert_enrollments: [enr(1)], module_progress: passedMods(1, 7) }), {
      rpc: { submit_exam: (b) => { graded = b; return { score: 85, passed: true, correct: 85, total: 100, attempts_used: 1, locked: false, retry_available: false }; } } });
    await o.pg.evaluate(async () => { startExam(); FINAL_EXAM_QUESTIONS.forEach((_, i) => userAnswers[i] = 0); await submitExam(); });
    await o.pg.waitForTimeout(2000);
    const res = await text(o.pg);
    if (!graded || graded.p_cert_number !== 1) bad.push('exam answers were not sent to the server for grading');
    if (!/85%/.test(res) || !/Congratulations|Passed/i.test(res)) bad.push('student did not see the exam result');
    if (o.errs.length) bad.push('script error: ' + o.errs[0]); await o.ctx.close();
    // 48-hour wait
    o = await open('exam.html?cert=1', makeDB({ cert_enrollments: [enr(1, { exam_attempts_used: 1, last_exam_attempt_at: new Date().toISOString() })], module_progress: passedMods(1, 7) }));
    if (!/48-hour|Cooldown/i.test(await text(o.pg))) bad.push('48-hour wait between attempts not shown'); await o.ctx.close();
    // locked after 3 attempts
    o = await open('exam.html?cert=1', makeDB({ cert_enrollments: [enr(1, { exam_attempts_used: 3, exam_locked: true })], module_progress: passedMods(1, 7) }));
    if (!/Locked/i.test(await text(o.pg))) bad.push('exam not locked after 3 attempts'); await o.ctx.close();
    record(A, 'Exam needs all quizzes, is graded on the server, enforces the 48-hour wait and 3-attempt limit', bad.length ? 'fail' : 'pass', bad.join('; ') || 'all exam rules work');
  });

  await section(A, 'CMGI prerequisites', async () => {
    const bad = []; const db = () => makeDB({ cert_enrollments: [1, 2, 3, 4].map(n => enr(n, { purchase_type: 'package' })), module_progress: passedMods(4, 6) });
    for (const u of ['viewer.html?cert=4', 'quiz.html?cert=4&module=1', 'exam.html?cert=4']) {
      const o = await open(u, db()); if (!/dashboard\.html/.test(o.pg.url())) bad.push(`${u.split('?')[0]} opened without Certs 1-3 passed`); await o.ctx.close();
    }
    record(A, 'CMGI stays locked until Certs 1-3 are passed', bad.length ? 'fail' : 'pass', bad.join('; ') || 'slides, quizzes and exam all blocked');
  });

  await section(A, 'Certificates', async () => {
    const bad = [];
    let o = await open('certificate.html?cert=2', makeDB({ cert_enrollments: [enr(2)] }));
    if (!/haven.t earned/i.test(await text(o.pg))) bad.push('certificate shown before passing'); await o.ctx.close();
    o = await open('certificate.html?cert=1', makeDB({ cert_enrollments: [enr(1, { cert_status: 'passed', passed_date: '2026-09-01', exam_score: 90 })], issued_certificates: [{ user_id: UID, cert_number: 1, certificate_number: 1200, issued_date: '2026-09-01' }] }));
    const t = await text(o.pg);
    if (/haven.t earned/i.test(t) || !/Diagnostics Test/.test(t)) bad.push('passed student cannot see their certificate');
    if (o.errs.length) bad.push('script error: ' + o.errs[0]); await o.ctx.close();
    record(A, 'Certificate only for students who passed, and shows their name', bad.length ? 'fail' : 'pass', bad.join('; ') || 'locked before passing, shown with name after passing');
  });

  await browser.close(); srv.close();
}

// ================================================================= REPORT
function report() {
  const fails = results.filter(r => r.status === 'fail'), warns = results.filter(r => r.status === 'warn');
  const when = new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'full', timeStyle: 'short' });
  const head = fails.length ? `## ❌ ${fails.length} problem${fails.length > 1 ? 's' : ''} found` : warns.length ? '## ⚠️ Working, with notes' : '## ✅ Everything is working';
  const icon = s => s === 'pass' ? '✅' : s === 'warn' ? '⚠️' : '❌';
  let md = `# Mid-America Watershed.Org - site diagnostics\n\n${head}\n\n${when} (Central)  \n${results.length} checks: ${results.length - fails.length - warns.length} passed, ${warns.length} notes, ${fails.length} problems\n\n`;
  if (fails.length) md += `### Needs attention\n${fails.map(r => `- **${r.area} - ${r.check}:** ${r.detail}`).join('\n')}\n\n`;
  let area = '';
  md += '### All checks\n';
  for (const r of results) {
    if (r.area !== area) { area = r.area; md += `\n**${area}**\n\n| | Check | Result |\n|---|---|---|\n`; }
    md += `| ${icon(r.status)} | ${r.check} | ${(r.detail || '').replace(/\|/g, '/')} |\n`;
  }
  md += '\n_Student walkthrough checks use a fake test login and fake data. Real students, payments and results are never touched._\n';
  fs.writeFileSync(path.join(__dirname, 'report.md'), md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log('\n' + md);
  return fails.length;
}

(async () => {
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const steps = { live: liveSite, slides, payments, database, code: codeHealth, walkthrough };
  for (const [k, fn] of Object.entries(steps)) if (!only.length || only.includes(k)) await fn();
  const fails = report();
  process.exit(fails ? 1 : 0);
})();
