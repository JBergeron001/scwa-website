// Fake login + fake database used by the browser tests.
// Lets the diagnostics walk through the course as a student WITHOUT touching
// the real database, real accounts or real payments.
const fs = require('fs');
const path = require('path');

const UID = '11111111-2222-3333-4444-555555555555';
const EMAIL = 'diagnostics-test@example.com';

// supabase-js is served from node_modules instead of the CDN so tests run offline
const UMD = fs.readFileSync(
  path.join(__dirname, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), 'utf8');

// A plain 16:9 test slide (red border, text at every edge) so layout checks can see clipping
const SLIDE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">
<rect x="6" y="6" width="1588" height="888" fill="#fff" stroke="red" stroke-width="12"/>
<text x="40" y="90" font-size="70" font-family="sans-serif">TOP EDGE</text>
<text x="40" y="860" font-size="70" font-family="sans-serif">BOTTOM EDGE</text></svg>`;

function makeDB(over = {}) {
  return Object.assign({
    profiles: [{ id: UID, full_name: 'Diagnostics Test', email: EMAIL, user_number: 9999, is_admin: false }],
    cert_enrollments: [], module_progress: [], issued_certificates: [], cert_renewals: [],
    ceu_activities: [], launch_whitelist: [], purchases: [], exam_attempts: [], comp_grants: [],
  }, over);
}

function parseFilters(sp) {
  const f = [];
  for (const [k, v] of sp) {
    if (['select', 'order', 'limit', 'on_conflict', 'columns', 'offset'].includes(k)) continue;
    const m = v.match(/^(eq|neq|in|gte|lte|gt|lt|is)\.(.*)$/);
    if (m) f.push([k, m[1], m[2]]);
  }
  return f;
}
function matches(row, f) {
  return f.every(([k, op, v]) => {
    const x = row[k]; const s = x == null ? 'null' : String(x);
    if (op === 'eq' || op === 'is') return s === v;
    if (op === 'neq') return s !== v;
    if (op === 'in') return v.replace(/^\(|\)$/g, '').split(',').map(t => t.replace(/"/g, '')).includes(s);
    if (op === 'gte') return x >= v; if (op === 'lte') return x <= v;
    if (op === 'gt') return x > v; if (op === 'lt') return x < v;
    return true;
  });
}

// rpc: { name: (body, db) => result }  — throw {message} to simulate a server refusal
async function attach(page, db, { log = [], rpc = {}, loggedIn = true } = {}) {
  const user = { id: UID, email: EMAIL, aud: 'authenticated', role: 'authenticated', user_metadata: { full_name: 'Diagnostics Test' }, app_metadata: {} };
  if (loggedIn) {
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const tok = 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ sub: UID, email: EMAIL, exp, role: 'authenticated' })).toString('base64url') + '.sig';
    await page.addInitScript(([t, u, e]) => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('sb-')) localStorage.removeItem(k);
      localStorage.setItem('sb-wncnxgyupryvrqkycvzp-auth-token', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: e, expires_in: 86400, token_type: 'bearer', user: u }));
    }, [tok, user, exp]);
  }
  await page.addInitScript(() => { window.alert = () => {}; window.confirm = () => true; });

  await page.route('**/*', async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return route.continue();
    if (u.href.includes('supabase-js')) return route.fulfill({ body: UMD, contentType: 'application/javascript' });
    if (u.hostname.includes('cloudinary')) return route.fulfill({ body: SLIDE_SVG, contentType: 'image/svg+xml' });
    if (u.hostname.endsWith('supabase.co')) {
      const p = u.pathname;
      if (p.startsWith('/auth/v1/user')) return loggedIn
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) })
        : route.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"no session"}' });
      if (p.startsWith('/auth/v1/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      const m = p.match(/^\/rest\/v1\/(rpc\/)?(\w+)/);
      if (!m) return route.fulfill({ status: 404, body: '{}' });
      const name = m[2], meth = req.method();
      const single = (req.headers()['accept'] || '').includes('pgrst.object');
      let body; try { body = req.postDataJSON(); } catch (e) {}
      log.push(`${meth} ${m[1] ? 'rpc/' : ''}${name}`);
      if (m[1]) {
        try {
          const out = rpc[name] ? rpc[name](body || {}, db) : null;
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
        } catch (e) {
          return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'P0001', message: e.message || String(e) }) });
        }
      }
      db[name] = db[name] || [];
      const f = parseFilters(u.searchParams);
      let rows;
      if (meth === 'GET' || meth === 'HEAD') rows = db[name].filter(x => matches(x, f));
      else if (meth === 'POST') {
        const arr = Array.isArray(body) ? body : [body];
        const oc = (u.searchParams.get('on_conflict') || '').split(',').filter(Boolean);
        rows = arr.map(b => {
          const ex = oc.length && db[name].find(x => oc.every(k => String(x[k]) === String(b[k])));
          if (ex) { Object.assign(ex, b); return ex; }
          const n = { ...b }; db[name].push(n); return n;
        });
      } else if (meth === 'PATCH') { rows = db[name].filter(x => matches(x, f)); rows.forEach(x => Object.assign(x, body)); }
      else if (meth === 'DELETE') { rows = db[name].filter(x => matches(x, f)); db[name] = db[name].filter(x => !rows.includes(x)); }
      else rows = [];
      if (single) {
        if (rows.length !== 1) return route.fulfill({ status: 406, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }) });
        return route.fulfill({ status: 200, contentType: 'application/vnd.pgrst.object+json', body: JSON.stringify(rows[0]) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `0-${rows.length}/${rows.length}` }, body: JSON.stringify(rows) });
    }
    return route.abort(); // fonts, analytics, Stripe etc. are not needed for these tests
  });
}

module.exports = { attach, makeDB, UID, EMAIL };
