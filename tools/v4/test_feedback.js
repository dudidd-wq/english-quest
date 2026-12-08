#!/usr/bin/env node
// eq-4.0.0 PLAN §10.2 per-game feedback: after a WRONG answer every game shows a ✕ mark (.mark.no) + error state and announces it
// in #feedback (role=status); after a RIGHT answer a ✓ (.mark.ok or the correct option marked). EQ_URL=... node tools/v4/test_feedback.js
const { BASE, sleep, launch, onboard } = require('./common');
const errs = [], log = []; const ok = (c, m) => { (c ? log : errs).push((c ? 'PASS ' : 'FAIL ') + m); };
const state = page => page.evaluate(() => ({ no: document.querySelectorAll('.mark.no').length, okm: document.querySelectorAll('.mark.ok').length, miss: document.querySelectorAll('.miss, .opt.wrong, .opt.bad').length, live: (document.getElementById('feedback')?.textContent || document.querySelector('.fb[aria-live], .fb[role=status]')?.textContent || '').trim() }));
async function open(page, route) { await page.goto(BASE + '/#/map'); await sleep(150); await page.goto(BASE + route); await page.waitForSelector('.game', { timeout: 10000 }); await sleep(500); if (await page.$('.modal .btn.ghost')) { await page.click('.modal .btn.ghost'); await sleep(300); } }
const choiceWrong = page => page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; const b = o.find(x => !x._ok); b?.click(); return !!b; });
const choiceRight = page => page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; const b = o.find(x => x._ok); b?.click(); return !!b; });
const innerWidthOf = () => 390;
const GAMES = {
  choice: async page => { await page.waitForSelector('.opts .opt'); await sleep(200); return choiceWrong(page); },
  match: async page => { await page.waitForSelector('.encol button'); return page.evaluate(() => { const e = document.querySelector('.encol button:not([disabled])'); const hb = [...document.querySelectorAll('.hecol button:not([disabled])')].find(x => x.w.n !== e.w.n); e.click(); hb.click(); return true; }); },
  memory: async page => { await page.waitForSelector('.mcard'); return page.evaluate(() => { const c = [...document.querySelectorAll('.mcard')]; const a = c[0]; const b = c.find(x => x !== a && x.c.w.n !== a.c.w.n); a.click(); b.click(); return true; }); },
  scramble: async page => { // fill the slots in an order; if that happened to be right, the next word gets the opposite order
    for (let round = 0; round < 4; round++) {
      await page.waitForSelector('.bank button:not([disabled])', { timeout: 5000 });
      for (let k = 0; k < 40; k++) { const left = await page.evaluate(rev => { const b = [...document.querySelectorAll('.bank button:not([disabled])')]; if (!b.length) return 0; (rev ? b[b.length - 1] : b[0]).click(); return b.length; }, round % 2 === 0); if (!left) break; await sleep(60); }
      await sleep(200); if (await page.$('.mark.no')) return true; await sleep(1500);
    } return true; },
  typing: async page => { await page.waitForSelector('input.typein'); await page.fill('input.typein', 'qqqzzz'); await page.keyboard.press('Enter'); return true; },
};
const CASES = [
  [3, 'pics', 'choice'], [4, 'listen', 'choice'], [4, 'match', 'match'], [4, 'memory', 'memory'], [4, 'scramble', 'scramble'],
  [5, 'fill', 'choice'], [10, 'forms', 'choice'], [10, 'blitz', 'choice'], [4, 'boss', 'choice'], [11, 'boss', 'choice'],
  [4, 'study:type', 'typing'], [131, 'match', 'match'], [131, 'fill', 'choice'],
];
(async () => {
  const b = await launch(); const byGrade = {};
  for (const c of CASES) (byGrade[c[0]] = byGrade[c[0]] || []).push(c);
  for (const g of Object.keys(byGrade)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(`FAIL g${g} pageerror ${e.message}`));
    await onboard(page, +g);
    await page.evaluate(async () => { const s = await import('./js/store.js'); const G = await import('./js/games.js'); const r = s.stageRec(0); r.games.intro = 3; G.practiceFor(0).forEach(x => r.games[x] = 2); s.save(true); });
    for (const [, game, kind] of byGrade[g]) {
      const route = game.startsWith('study:') ? '#/study/' + game.split(':')[1] : '#/play/0/' + game;
      try {
        await open(page, '/' + route);
        await page.evaluate(() => { const f = document.getElementById('feedback'); if (f) f.textContent = ''; });
        await GAMES[kind](page); await sleep(kind === 'scramble' ? 250 : 120);
        const s = await state(page);
        ok(s.no > 0 && /^(לא|התשובה)/.test(s.live), `g${g} ${game}: wrong → ✕ mark + announcement ${JSON.stringify(s)}`);
        if (kind === 'choice') {
          await sleep(1600); if (await page.$('.opts .opt:not([disabled])')) { await page.evaluate(() => { document.getElementById('feedback').textContent = ''; }); await choiceRight(page); await sleep(120);
            const r = await state(page); ok(r.okm > 0 && /^נכון/.test(r.live), `g${g} ${game}: right → ✓ mark + "נכון" ${JSON.stringify(r)}`); 
            const fl = await page.evaluate(() => [...document.querySelectorAll('.floaty')].map(f => { const r = f.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }));
            ok(fl.every(([l, t, r, b]) => l >= 0 && t >= 0 && r <= innerWidthOf(page) && b <= 844), `g${g} ${game}: +XP floaty stays inside the viewport ${JSON.stringify(fl)}`); }
        }
      } catch (e) { errs.push(`FAIL g${g} ${game}: ${e.message.split('\n')[0]}`); }
    }
    await ctx.close();
  }
  await b.close();
  console.log(log.join('\n')); console.log(errs.join('\n'));
  console.log(`\nTEST_FEEDBACK ${errs.length ? 'FAIL' : 'PASS'} pass=${log.length} fail=${errs.length}`);
  process.exit(errs.length ? 1 : 0);
})();
