#!/usr/bin/env node
// PLAN §10.5 live check after a release: fresh visitor → SW controls the page, caches = eq-shell-<VERSION> + eq-audio-v2, Heebo + css precached,
// offline reload still renders the map with the new skin. usage: EQ_URL=https://dudidd-wq.github.io/english-quest VERSION=eq-4.0.0 node tools/v4/live_cache.js
const { BASE, sleep, launch, onboard } = require('./common');
const VERSION = process.env.VERSION || 'eq-4.0.0'; const errs = [], log = []; const ok = (c, m) => { (c ? log : errs).push((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
  page.on('pageerror', e => errs.push('FAIL pageerror ' + e.message));
  await onboard(page, 11);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.reload(); await page.waitForSelector('.mapv .hud'); await sleep(1500);
  const st = await page.evaluate(async () => { const keys = await caches.keys(); const shell = keys.find(k => k.startsWith('eq-shell-')); const c = shell && await caches.open(shell); const reqs = c ? (await c.keys()).map(r => new URL(r.url).pathname) : [];
    const sw = await (await fetch('./sw.js', { cache: 'no-store' })).text();
    return { ctrl: !!navigator.serviceWorker.controller, keys, heebo: reqs.some(p => p.endsWith('fonts/heebo.woff2')), css: reqs.some(p => p.endsWith('css/style.css')), n: reqs.length, ver: (sw.match(/VERSION = '([^']+)'/) || [])[1] }; });
  ok(st.ver === VERSION, `served sw.js VERSION ${st.ver}`);
  ok(st.ctrl && st.keys.includes('eq-shell-' + VERSION) && st.keys.includes('eq-audio-v2'), `SW controls, caches ${JSON.stringify(st.keys)}`);
  ok(st.heebo && st.css, `Heebo + css precached (${st.n} files)`);
  await ctx.setOffline(true); await page.reload(); await page.waitForSelector('.mapv .hud', { timeout: 15000 }).catch(() => {});
  const off = await page.evaluate(() => ({ map: !!document.querySelector('.mapv .hud'), skin: document.documentElement.className, font: getComputedStyle(document.body).fontFamily }));
  ok(off.map && /theme-bagrut/.test(off.skin), `offline reload renders the map ${JSON.stringify(off)}`);
  await b.close();
  console.log(log.join('\n')); console.log(errs.join('\n')); console.log(`\nLIVE_CACHE ${errs.length ? 'FAIL' : 'PASS'} pass=${log.length} fail=${errs.length}`); process.exit(errs.length ? 1 : 0);
})();
