'use strict';
/* Har baar check wala process — ek command, sab check.
   Chalao:  cd backend && npm run check-all
   Har GitHub push se pehle yahi chalana hai.
   Sab pass ho to exit 0, kuch fail ho to exit 1 aur saaf report. */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

// Live flow apni alag temp data file use kare — asli data ko haath nahi
process.env.TWIGGY_DATA_FILE = path.join(os.tmpdir(),
  `twiggy-checkall-${process.pid}-${Date.now()}.json`);

const ROOT = path.join(__dirname, '..', '..');
const results = [];
function report(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? '✅ PASS' : '❌ FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}
function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function tail(out, n = 6) { return out.trim().split('\n').slice(-n).join('\n'); }

async function main() {
  console.log('🧞 Twiggy Genie — har baar check wala process');
  console.log('   Ek command: cd backend && npm run check-all\n');

  // 1) Version har jagah ek jaisa hai kya
  const appJs = fs.readFileSync(path.join(ROOT, 'backend/src/app.js'), 'utf8');
  const version = (appJs.match(/const VERSION='([^']+)'/) || [])[1] || '';
  const versionFiles = ['backend/src/server.js', 'START-Twiggy.bat', 'README.md'];
  const versionOk = !!version && versionFiles.every(f =>
    fs.readFileSync(path.join(ROOT, f), 'utf8').includes(version));
  report('Version har jagah ek jaisa', versionOk, version || 'version nahi mila');

  // 2) Secret scan — tracked files me asli MongoDB link / band naam nahi
  const tracked = run('git', ['ls-files'], ROOT).out.trim().split('\n').filter(Boolean);
  const allowedUri = /(USERNAME:PASSWORD|mongodb(\+srv)?:\/\/x\/y|mongodb:\/\/mock|mongodb\+srv:\/\/\.\.\.)/;
  const banned = [['india', 'ai', 'open'].join(' '), 'accio' + 'job', 'walk' + 'through'];
  const secretHits = [];
  for (const f of tracked) {
    let text = '';
    try { text = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/mongodb(\+srv)?:\/\/[^\s'"`]+/g))
      if (!allowedUri.test(m[0])) secretHits.push(`${f}: MongoDB link jaisa text`);
    const lower = text.toLowerCase();
    for (const b of banned) if (lower.includes(b)) secretHits.push(`${f}: band naam`);
  }
  report('Secret scan (asli link / band naam nahi)', secretHits.length === 0,
    secretHits.length ? secretHits.join('; ') : `${tracked.length} file check`);

  // 3) Frontend duplicate id + JS syntax
  const html = fs.readFileSync(path.join(ROOT, 'frontend/index.html'), 'utf8');
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  const dupOk = new Set(ids).size === ids.length;
  let syntaxOk = true;
  try { const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]); if(!scripts.length)throw new Error('script nahi'); scripts.forEach(s=>new Function(s)); } catch { syntaxOk = false; }
  report('Frontend duplicate id nahi + JS syntax sahi', dupOk && syntaxOk, `${ids.length} id`);

  // 4) Backend test
  if (!fs.existsSync(path.join(ROOT, 'backend/node_modules'))) {
    console.log('   backend node_modules nahi hai, npm ci chala raha hu…');
    run('npm', ['ci'], path.join(ROOT, 'backend'));
  }
  const test = run('npm', ['test'], path.join(ROOT, 'backend'));
  const testCount = (test.out.match(/pass (\d+)/) || [])[1];
  report('Backend test', test.code === 0,
    test.code === 0 ? `${testCount || '?'} pass` : '\n' + tail(test.out));

  // 5) Evals
  const ev = run('npm', ['run', 'eval'], path.join(ROOT, 'backend'));
  const evPass = (ev.out.match(/^PASS/gm) || []).length;
  const evFail = (ev.out.match(/^FAIL/gm) || []).length;
  report('Evals', ev.code === 0 && evFail === 0,
    ev.code === 0 ? `${evPass} pass, ${evFail} fail` : '\n' + tail(ev.out));

  // 6) Frontend build
  if (!fs.existsSync(path.join(ROOT, 'frontend/node_modules'))) {
    console.log('   frontend node_modules nahi hai, npm ci chala raha hu…');
    run('npm', ['ci'], path.join(ROOT, 'frontend'));
  }
  const build = run('npm', ['run', 'build'], path.join(ROOT, 'frontend'));
  report('Frontend build', build.code === 0,
    build.code === 0 ? 'vite build ok' : '\n' + tail(build.out));

  // 7) Live flow — asli server chala ke login/chat/cart/payment/order/track/MCP
  let liveOk = false, liveDetail = '';
  try {
    const app = require('../src/app');
    const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = async (method, p, { token, body } = {}) => {
      const r = await fetch(base + p, { method,
        headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    };
    const steps = [];
    const ok = (name, cond) => { steps.push(`${cond ? '✓' : '✗'} ${name}`); if (!cond) throw new Error(name); };

    const health = await call('GET', '/api/health');
    ok('health + version', health.status === 200 && health.json.version === version);
    const login = await call('POST', '/api/auth/login',
      { body: { email: 'demo@twiggy.in', password: 'demo1234' } });
    ok('demo login', login.status === 200 && !!login.json.token);
    const evalTok = await call('POST', '/api/eval/token',
      { body: { diet: 'veg', city: 'Lucknow', budget: 5000 } });
    ok('eval token', evalTok.status === 200 && !!evalTok.json.token);
    const token = evalTok.json.token;
    const tools = await call('POST', '/mcp', { token,
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} } });
    ok('MCP exactly 8 tools', tools.json.result.tools.length === 8);
    const chat = await call('POST', '/api/chat',
      { token, body: { message: 'biryani chahiye', stream: false } });
    ok('AI chat jawab', chat.status === 200 && (chat.json.events || []).length > 0);
    const rests = (await call('GET', '/api/restaurants?city=Lucknow&limit=12')).json.restaurants;
    const open = rests.find(x => x.isOpen) || rests[0];
    const menu = (await call('GET', `/api/restaurants/${open.id}/menu`, { token })).json.items;
    const add = await call('POST', '/api/cart/items',
      { token, body: { dishId: menu.find(i => i.available).id, quantity: 2 } });
    ok('cart add', add.status === 200);
    const pv = await call('POST', '/api/orders/preview', { token, body: {} });
    ok('bill preview + confirmation', pv.status === 200 && !!pv.json.confirmation_id);
    const pay = await call('POST', '/api/payment/demo',
      { token, body: { confirmation_id: pv.json.confirmation_id, method: 'paytm' } });
    ok('Paytm DEMO payment', pay.status === 200);
    let order = await call('POST', '/api/orders',
      { token, body: { confirmation_id: pv.json.confirmation_id, paymentId: pay.json.id } });
    for (let i = 0; i < 3 && order.status !== 200; i++)
      order = await call('POST', '/api/orders',
        { token, body: { confirmation_id: pv.json.confirmation_id, paymentId: pay.json.id } });
    ok('order PLACED', order.status === 200 && order.json.status === 'placed');
    const track = await call('GET', `/api/orders/${order.json.id}/track`, { token });
    ok('tracking', track.status === 200);
    server.close();
    liveOk = true; liveDetail = steps.join(', ');
  } catch (e) {
    liveDetail = 'fail step: ' + e.message;
  }
  report('Live flow (login/chat/cart/payment/order/track/MCP)', liveOk, liveDetail);

  // Final report
  const passed = results.filter(r => r.pass).length;
  console.log(`\n===== CHECK REPORT: ${passed}/${results.length} pass =====`);
  if (passed === results.length) {
    console.log('✅ SAB PASS — GitHub push kar sakte ho.');
  } else {
    console.log('❌ KUCH FAIL HAI — pehle theek karo, push mat karo:');
    for (const r of results.filter(r => !r.pass)) console.log('   - ' + r.name);
    process.exit(1);
  }
}
main().catch(e => { console.error('❌ Check process ruk gaya:', e.message); process.exit(1); });
