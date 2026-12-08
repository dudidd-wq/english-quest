#!/usr/bin/env node
// eq-4.0.0 checks (PLAN §10.2 / Appendix B rows 46–52): gameplay unchanged vs 3.8.0, no boss/island wording in bagrut/adult (DOM text scan),
// focus + document.title per screen, collapsed chapters not focusable, calm switch, no nav in game routes, answer feedback marks, sticky mapbar,
// DOM order = side before main, no confirm()/prompt(), accessible dialogs, no confetti for bagrut. EQ_URL=... node tools/v4/test_v4.js
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const { BASE, sleep, launch, onboard } = require('./common');
const errs = [], log = []; const ok = (c, m) => { (c ? log : errs).push((c ? 'PASS ' : 'FAIL ') + m); };
const ROOT = path.resolve(__dirname, '../..');
const SKIP = (process.env.SKIP || '').split(',');
(async () => {
  const nat = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).flatMap(f => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').split('\n').map((l, i) => [f + ':' + (i + 1), l])).filter(([, l]) => /(^|[^.\w])(confirm|prompt|alert)\(/.test(l) && !/replacement for/.test(l)).map(([w]) => w);   // portable (no grep)
  ok(nat.length === 0, 'no confirm()/prompt()/alert() in js ' + nat.join(' | '));
  const b = await launch();
  if (!SKIP.includes('gameplay')) {
    const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'gameplay_base_3.8.0.json'), 'utf8'));
    for (const g of Object.keys(base)) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
      await onboard(page, +g);
      const cur = await page.evaluate(async () => {
        const G = await import('./js/games.js'); const d = await import('./js/data.js'); const s = await import('./js/store.js');
        const n = d.D.stages.length, idx = [0, 1, 2, 3, Math.floor(n / 2), n - 1];
        return { track: s.S.profile.track, theme: d.themeOf(s.S.profile.grade), pace: G.pace(), stages: n,
          practice: idx.map(i => G.practiceFor(i)), pool: idx.map(i => G.missionPool(i)), nodes: document.querySelectorAll('button.node').length, worlds: document.querySelectorAll('section.world').length };
      });
      const B0 = { ...base[g] }; delete B0.mapShortcuts; const same = JSON.stringify(cur) === JSON.stringify(B0);
      ok(same, `g${g} gameplay identical to 3.8.0` + (same ? '' : ` ${JSON.stringify(cur).slice(0, 300)} vs ${JSON.stringify(B0).slice(0, 300)}`));
      await ctx.close();
    }
  }
  const WN = await (async () => { const ctx = await b.newContext(); const p = await ctx.newPage(); await p.goto(BASE + '/'); const r = await p.evaluate(async () => { const d = await import('./js/data.js'); return d.WORLDS.flatMap(w => [w.name, w.bossName]); }); await ctx.close(); return r; })();
  for (const g of [11, 131]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(`FAIL g${g} pageerror ${e.message}`));
    await onboard(page, g);
    const scan = async where => {
      const txt = await page.evaluate(() => { const parts = [document.body.innerText]; document.querySelectorAll('[aria-label]').forEach(e => parts.push(e.getAttribute('aria-label'))); parts.push(document.title); return parts.join('\n'); });
      const bad = [];
      if (/בוס/.test(txt)) bad.push('בוס: ' + (txt.match(/[^\n]*בוס[^\n]*/) || [''])[0].slice(0, 80));
      for (const n of WN) if (txt.includes(n)) bad.push(n);
      if (g === 131 && /בוחן פרק|(^|[\s:·])קרב([\s!.,]|$)/m.test(txt)) bad.push('adult term: ' + (txt.match(/[^\n]*(בוחן פרק|קרב)[^\n]*/) || [''])[0].slice(0, 80));
      ok(bad.length === 0, `g${g} ${where}: no boss/island wording ${bad.join(' | ')}`);
    };
    await sleep(500); await scan('map');
    await page.goto(BASE + '/#/stage/0'); await page.waitForSelector('.stagev'); await scan('stage');
    await page.evaluate(async () => { const s = await import('./js/store.js'); const G = await import('./js/games.js'); const r = s.stageRec(0); r.games.intro = 3; G.practiceFor(0).slice(0, 2).forEach(x => r.games[x] = 2); s.save(true); });
    await page.goto(BASE + '/#/map'); await page.goto(BASE + '/#/stage/0'); await page.waitForSelector('.stagev'); await scan('stage (boss open)');
    await page.goto(BASE + '/#/play/0/boss'); await page.waitForSelector('.game'); await sleep(400);
    await scan('boss heart dialog');
    if (await page.$('.modal .btn.ghost')) await page.click('.modal .btn.ghost');
    await sleep(500); await scan('boss play');
    for (let k = 0; k < 150 && !(await page.$('.rbox')); k++) { await page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; (o.find(b => !b._ok) || o[0])?.click(); }); await sleep(300); }
    await page.waitForSelector('.rbox', { timeout: 20000 }).catch(() => {}); await scan('boss result (loss)');
    await page.goto(BASE + '/#/map'); await sleep(200); await page.goto(BASE + '/#/play/0/boss'); await page.waitForSelector('.game'); await sleep(300);
    if (await page.$('.modal .btn.ghost')) await page.click('.modal .btn.ghost');
    for (let k = 0; k < 150 && !(await page.$('.rbox')); k++) { await page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; (o.find(b => b._ok) || o[0])?.click(); }); await sleep(250); }
    await page.waitForSelector('.rbox', { timeout: 20000 }).catch(() => {}); await scan('boss result (win)');
    await page.goto(BASE + '/#/ach'); await sleep(300); await scan('achievements');
    await page.goto(BASE + '/#/shop'); await sleep(300); await scan('shop');
    await page.goto(BASE + '/#/parent'); await sleep(300);
    const a = await page.locator('.gatebox .big').textContent().catch(() => null);
    if (a) { const [x, y] = a.match(/\d+/g).map(Number); await page.fill('.gatebox input', String(x * y)); await page.click('.gatebox .btn.primary'); await page.waitForSelector('.kpis'); }
    await scan('parent');
    ok(await page.evaluate(() => document.documentElement.classList.contains('theme-parent')), `g${g} parent area has theme-parent`);
    await page.goto(BASE + '/#/map'); await page.waitForSelector('.mapv'); await sleep(300);
    ok(await page.evaluate(() => !document.documentElement.classList.contains('theme-parent')), `g${g} map drops theme-parent`);
    const ch = await page.evaluate(() => ({ n: document.querySelectorAll('section.world.chapter').length, hidden: document.querySelectorAll('.chgrid[hidden]').length, open: document.querySelectorAll('.chgrid:not([hidden])').length, tog: document.querySelectorAll('button.chtoggle[aria-expanded]').length }));
    ok(ch.n > 1 && ch.hidden === ch.n - 1 && ch.open === 1 && ch.tog === ch.n, `g${g} chapters: one open, others hidden ${JSON.stringify(ch)}`);
    const bidi = await page.evaluate(() => { const sm = document.querySelector('.wname small'); const b = sm?.querySelector('bdi'); return { range: b?.textContent, dir: b?.dir }; });
    ok(/^\d+[–-]\d+$/.test(bidi.range || '') && bidi.dir === 'ltr' && +bidi.range.split(/[–-]/)[0] < +bidi.range.split(/[–-]/)[1], `g${g} chapter range is one LTR run "a–b" ${JSON.stringify(bidi)}`);
    let inHidden = false; for (let k = 0; k < 50; k++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => !!document.activeElement?.closest('[hidden]'))) inHidden = true; }
    ok(!inHidden, `g${g} Tab never enters a collapsed chapter`);
    await page.evaluate(() => document.querySelectorAll('button.chtoggle')[1].click());
    ok(await page.evaluate(() => document.querySelectorAll('.chgrid:not([hidden])').length === 2), `g${g} chtoggle opens a chapter`);
    ok(await page.evaluate(() => [...document.querySelectorAll('button.node')].every(n => !n.style.transform)), `g${g} chapter nodes have no inline offset`);
    await ctx.close();
  }
  for (const g of [4, 8]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(`FAIL g${g} pageerror ${e.message}`));
    await onboard(page, g); await sleep(400);
    ok(await page.evaluate(() => { const s = document.querySelector('.mapgrid > .side'), m = document.querySelector('.mapgrid > .mapmain'); return !!(s && m && (s.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)); }), `g${g} .side precedes .mapmain in DOM`);
    ok(await page.evaluate(() => !!document.querySelector('svg.trail path')), `g${g} trail path drawn`);
    ok(await page.evaluate(() => [...document.querySelectorAll('svg.ic')].every(e => e.namespaceURI === 'http://www.w3.org/2000/svg' && e.querySelector('use')?.getAttribute('href')?.startsWith('#'))), `g${g} every svg.ic is a real SVG using the local sprite`);
    await page.goto(BASE + '/#/shop'); await sleep(300);
    const poor = page.locator('button.buy[aria-disabled="true"]').first();
    if (await poor.count()) { await poor.click({ force: true }); await sleep(200); ok(await page.evaluate(() => { const t = document.getElementById('toast'); return !!t && t.classList.contains('show') && /מטבעות/.test(t.textContent); }), `g${g} a too-expensive item explains itself in a toast`); }
    await page.goto(BASE + '/#/map'); await sleep(300);
    const titles = {};
    for (const r of ['study', 'ach', 'shop', 'me', 'map']) {
      await page.goto(BASE + '/#/' + r); await sleep(350);
      const f = await page.evaluate(() => ({ tag: document.activeElement?.tagName, title: document.title }));
      titles[r] = f.title; ok(/^H[12]$/.test(f.tag), `g${g} #/${r} focus on heading (${f.tag})`);
    }
    ok(new Set(Object.values(titles)).size === 5, `g${g} document.title differs per screen ${JSON.stringify(titles)}`);
    for (const r of ['#/play/0/intro', '#/study/cards']) { await page.goto(BASE + '/' + r); await page.waitForSelector('.game'); await sleep(300); ok(!(await page.$('nav.bottom')), `g${g} ${r}: no nav`); }
    await page.goto(BASE + '/#/play/0/listen'); await page.waitForSelector('.opts .opt'); await sleep(300);
    await page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt')]; o.find(b => !b._ok).click(); }); await sleep(150);
    const fb = await page.evaluate(() => ({ no: !!document.querySelector('.opt .mark.no'), okm: !!document.querySelector('.opt.right .mark.ok'), live: document.getElementById('feedback')?.textContent }));
    ok(fb.no && fb.okm && /^לא נכון/.test(fb.live || ''), `g${g} wrong answer: ✕ + ✓ + announcement ${JSON.stringify(fb)}`);
    await sleep(1800);
    await page.click('.icon-btn.quit'); await sleep(250);
    const dlg = await page.evaluate(() => { const d = document.querySelector('.sheet[role=dialog][aria-modal=true]'); return d ? { lab: !!document.getElementById(d.getAttribute('aria-labelledby')), inert: document.getElementById('app').inert, focusIn: d.contains(document.activeElement) } : null; });
    ok(dlg && dlg.lab && dlg.inert && dlg.focusIn, `g${g} quit uses an accessible dialog ${JSON.stringify(dlg)}`);
    await page.keyboard.press('Escape'); await sleep(150);
    ok(!(await page.$('.sheet')) && !!(await page.$('.game')), `g${g} Escape closes the dialog, game continues`);
    ok(await page.evaluate(() => !!document.activeElement?.classList.contains('quit') && !document.getElementById('app').inert), `g${g} focus returns to the quit button, #app not inert`);
    await page.click('.icon-btn.quit'); await sleep(200); await page.click('.sheet [data-ok]'); await sleep(400);
    ok(!!(await page.$('.stagev')), `g${g} confirming quit returns to the stage`);
    await page.goto(BASE + '/#/me'); await sleep(300);
    await page.locator('label.toggle', { hasText: 'אנימציות' }).click(); await sleep(100);
    const calm = await page.evaluate(async () => { const u = await import('./js/util.js'); return { cls: document.documentElement.classList.contains('calm'), red: u.reduced() }; });
    ok(calm.cls && calm.red, `g${g} animations switch → html.calm + reduced() ${JSON.stringify(calm)}`);
    await page.reload(); await page.waitForSelector('.hud'); ok(await page.evaluate(() => document.documentElement.classList.contains('calm')), `g${g} calm survives reload`);
    const pathCalm = await page.evaluate(async () => { const s = await import('./js/store.js'); s.S.settings.juice = true; location.hash = '#/shop'; await new Promise(r => setTimeout(r, 300)); const off = document.documentElement.classList.contains('calm');
      s.S.settings.juice = false; location.hash = '#/ach'; await new Promise(r => setTimeout(r, 300)); return { off, on: document.documentElement.classList.contains('calm') }; });
    ok(!pathCalm.off && pathCalm.on, `g${g} every route re-applies calm from the current profile (launcher/restore/new-profile paths) ${JSON.stringify(pathCalm)}`);
    await page.goto(BASE + '/#/map'); await sleep(300);
    const xp = await page.evaluate(() => { const t = document.querySelector('.xptxt'); const b = t?.querySelector('bdi'); return t ? { txt: t.textContent.trim(), bdi: b?.textContent, dir: b?.dir } : null; });
    ok(!xp || (xp.bdi === xp.txt && /^\d+ \/ \d+ XP$/.test(xp.bdi) && xp.dir === 'ltr'), `g${g} HUD XP text is one LTR run "n / m XP" ${JSON.stringify(xp)}`);
    if (!SKIP.includes('layout')) {
      await page.goto(BASE + '/#/map'); await sleep(400); await page.evaluate(() => window.scrollTo(0, 1000)); await sleep(300);
      const st = await page.evaluate(() => { const m = document.querySelector('.mapbar').getBoundingClientRect().top, hd = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hud')); return { m, hd }; });
      ok(Math.abs(st.m - st.hd) <= 2, `g${g} .mapbar sticks at --hud after scrolling ${JSON.stringify(st)}`);
    }
    await ctx.close();
  }
  { const ctx = await b.newContext(); const page = await ctx.newPage(); await onboard(page, 11);
    const c = await page.evaluate(async () => { const s = await import('./js/store.js'); s.gainXp(5000); await new Promise(r => setTimeout(r, 300)); return document.querySelectorAll('.confetti').length; });
    ok(c === 0, `g11 level-up: no confetti (${c})`); await ctx.close(); }
  await b.close();
  console.log(log.join('\n')); console.log(errs.join('\n'));
  console.log(`\nTEST_V4 ${errs.length ? 'FAIL' : 'PASS'} pass=${log.length} fail=${errs.length}`);
  process.exit(errs.length ? 1 : 0);
})();
