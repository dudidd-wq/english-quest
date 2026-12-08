#!/usr/bin/env node
// PLAN §10.6 keyboard path: Tab order shows a visible focus ring (≥2px :focus-visible outline, ≥3:1 against the page; decorative shadows do not count – a negative control proves a removed ring fails), Enter activates the
// mission CTA and a game, the quit dialog traps Tab, Escape closes it and focus returns, keys 1–4 answer but not under a dialog. EQ_URL=... node tools/v4/test_kbd.js
const { BASE, sleep, launch, onboard } = require('./common');
const errs = [], log = []; const ok = (c, m) => { (c ? log : errs).push((c ? 'PASS ' : 'FAIL ') + m); };
const ring = page => page.evaluate(() => {
  const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e);
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = ([r, g, b]) => { const f = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let bg = null; for (let p = e.parentElement; p; p = p.parentElement) { const c = parse(getComputedStyle(p).backgroundColor); if (c && c[3] > 0.9) { bg = c; break; } } bg = bg || parse(getComputedStyle(document.body).backgroundColor) || [255, 255, 255, 1];
  const ow = parseFloat(s.outlineWidth) || 0, oc = parse(s.outlineColor), has = s.outlineStyle !== 'none' && ow >= 2;
  const shadow = s.boxShadow !== 'none' && /\d/.test(s.boxShadow);
  const cr = oc ? (Math.max(lum(oc), lum(bg)) + 0.05) / (Math.min(lum(oc), lum(bg)) + 0.05) : 0;
  return { tag: e.tagName.toLowerCase() + '.' + String(e.className).split(' ').slice(0, 2).join('.'), txt: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20), has, ow, cr: +cr.toFixed(2), shadow };
});
(async () => {
  const b = await launch();
  for (const [g, vp] of [[8, { width: 1280, height: 860 }], [11, { width: 1280, height: 860 }], [131, { width: 390, height: 844 }], [4, { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp }); const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(`FAIL g${g} pageerror ${e.message}`));
    await onboard(page, g); await sleep(400);
    const bad = []; let n = 0;
    for (let k = 0; k < 28; k++) { await page.keyboard.press('Tab'); await sleep(40); const r = await ring(page); if (!r) continue; n++; if (!(r.has && r.cr >= 3)) bad.push(r); }
    ok(n >= 8 && bad.length === 0, `g${g} map: ${n} Tab stops, each with a visible ≥3:1 focus ring ${JSON.stringify(bad.slice(0, 3))}`);
    { const off = await page.addStyleTag({ content: '*:focus-visible{outline:none!important}' }); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await sleep(60); const r = await ring(page);   // negative control: the predicate must reject a control whose ring was removed (even with a decorative shadow)
      ok(r && !(r.has && r.cr >= 3), `g${g} negative control: a focus ring removed by CSS is detected ${JSON.stringify(r)}`); await page.evaluate(el => el.remove(), off); }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.focus('button.cta'); await page.keyboard.press('Enter'); await page.waitForSelector('.stagev', { timeout: 5000 }).catch(() => {});
    ok(!!(await page.$('.stagev')), `g${g} Enter on the mission CTA opens the stage`);
    const hero = await page.$('.mission-hero button, .stagev .btn.primary'); if (hero) { await hero.focus(); await page.keyboard.press('Enter'); }
    await page.waitForSelector('.game', { timeout: 6000 }).catch(() => {}); ok(!!(await page.$('.game')), `g${g} Enter on the stage hero starts a game`);
    const pg = await page.evaluate(async () => (await import('./js/games.js')).practiceFor(0).find(x => ['listen', 'pics', 'fill', 'forms'].includes(x)) || 'listen');
    await page.goto(BASE + '/#/map'); await sleep(150); await page.goto(BASE + '/#/play/0/' + pg); await page.waitForSelector('.opts .opt'); await sleep(400);
    if (vp.width >= 1024) { await page.keyboard.press('2'); await sleep(150); ok(!!(await page.$('.opt .mark')), `g${g} key 2 answers the question`); }
    else await page.click('.opts .opt');
    await sleep(1800);   // (quitting asks only once something was answered)
    await page.focus('.icon-btn.quit'); await page.keyboard.press('Enter'); await sleep(250);
    const inDlg = []; for (let k = 0; k < 6; k++) { await page.keyboard.press('Tab'); inDlg.push(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))); }
    ok(inDlg.every(Boolean), `g${g} Tab stays inside the quit dialog ${JSON.stringify(inDlg)}`);
    const before = await page.evaluate(() => document.querySelectorAll('.opt .mark').length); await page.keyboard.press('1'); await sleep(150);
    ok(await page.evaluate(n => document.querySelectorAll('.opt .mark').length <= n, before), `g${g} key 1 does nothing while the dialog is open`);
    await page.keyboard.press('Escape'); await sleep(200);
    ok(!(await page.$('[role=dialog]')) && await page.evaluate(() => document.activeElement?.classList.contains('quit')), `g${g} Escape closes the dialog and focus returns to quit`);
    await ctx.close();
  }
  { // screen changes that keep the same hash + class (onboarding steps, restore, parent gate → parent area) must still move focus to the new heading
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage(); const { wipe } = require('./common');
    const act = () => page.evaluate(() => { const e = document.activeElement; return e ? e.tagName.toLowerCase() + (e.classList.contains('name') ? '.name' : '') + ':' + (e.textContent || '').trim().slice(0, 30) : ''; });
    await page.goto(BASE + '/manifest.webmanifest'); await wipe(page); await page.goto(BASE + '/#/', { waitUntil: 'networkidle' }); await sleep(300);
    await page.focus('button.gradebtn.wide'); await page.keyboard.press('Enter'); await page.waitForSelector('button.track-card'); await sleep(150);
    let a = await act(); ok(/^h[12]:/.test(a) && a.includes('אחרי'), `onboarding grade → level step focuses its heading (${a})`);
    await page.locator('button.track-card').first().focus(); await page.keyboard.press('Enter'); await page.waitForSelector('input.name'); await sleep(150);
    a = await act(); ok(a.startsWith('input.name'), `level → name step focuses the name field (${a})`);
    await page.fill('input.name', 'מקלדת'); await page.click('button.avpick'); await page.waitForSelector('.mapv .hud');
    await page.goto(BASE + '/#/parent'); await page.waitForSelector('.gatebox input.name'); await sleep(150);
    a = await act(); ok(a.startsWith('input.name'), `parent gate focuses its answer field (${a})`);
    const q = await page.$eval('.gatebox .big', e => e.textContent); const [x, y] = q.match(/\d+/g).map(Number);
    await page.fill('.gatebox input.name', String(x * y)); await page.keyboard.press('Enter'); await page.waitForSelector('.parentv .kpis, .parentv .kpi, .parentv h2', { timeout: 5000 }).catch(() => {}); await sleep(200);
    a = await act(); ok(/^h[12]:/.test(a) && !(await page.$('.gatebox')), `gate answer + Enter → parent area focuses its heading (${a})`);
    await page.evaluate(async () => (await import('./js/store.js')).leaveProfile()); await page.goto(BASE + '/#/'); await page.reload({ waitUntil: 'networkidle' }); await sleep(300);   // no current player → 'who' screen
    const add = page.locator('button', { hasText: 'שחקן/ית חדש/ה' });
    if (await add.count()) { await add.first().focus(); await page.keyboard.press('Enter'); await sleep(250); a = await act(); ok(/^h[12]:/.test(a), `who → new player step focuses its heading (${a})`); }
    else ok(false, 'who screen with "new player" button not shown after reload');
    await ctx.close();
  }
  await b.close();
  console.log(log.join('\n')); console.log(errs.join('\n'));
  console.log(`\nTEST_KBD ${errs.length ? 'FAIL' : 'PASS'} pass=${log.length} fail=${errs.length}`); process.exit(errs.length ? 1 : 0);
})();
