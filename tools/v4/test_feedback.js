#!/usr/bin/env node
// eq-4.0.0 PLAN §10.2 per-game feedback: after a WRONG answer every game shows a ✕ mark (.mark.no) + error state and announces it
// in #feedback (role=status); then a RIGHT answer on the same screen shows a ✓ (.mark.ok; typing: ✅ in its .fb) + "נכון/זוג" – every case, no silent skips.
// Covers stage games (pics, listen, match, memory, scramble, fill, forms, blitz, boss) and study modes (type, talk dialog choices, talk buildOne sentence building, reading). EQ_URL=... node tools/v4/test_feedback.js
const { BASE, sleep, launch, onboard } = require('./common');
const errs = [], log = []; const ok = (c, m) => { (c ? log : errs).push((c ? 'PASS ' : 'FAIL ') + m); };
const state = page => page.evaluate(() => ({ no: document.querySelectorAll('.mark.no').length, okm: document.querySelectorAll('.mark.ok').length, miss: document.querySelectorAll('.miss, .opt.wrong, .opt.bad').length, live: (document.getElementById('feedback')?.textContent || document.querySelector('.fb[aria-live], .fb[role=status]')?.textContent || '').trim() }));
async function open(page, route) { await page.goto(BASE + '/#/map'); await sleep(150); await page.goto(BASE + route); await page.waitForSelector('.game', { timeout: 10000 }); await sleep(500); if (await page.$('.modal .btn.ghost')) { await page.click('.modal .btn.ghost'); await sleep(300); } }
const choiceWrong = page => page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; const b = o.find(x => !x._ok); b?.click(); return !!b; });
const choiceRight = page => page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; const b = o.find(x => x._ok); b?.click(); return !!b; });
const innerWidthOf = () => 390;
async function buildSeq(page, wantRight) {
  return page.evaluate(async right => {
    const { D } = await import('./js/data.js');
    const norm = s => s.toLowerCase().replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim();
    const he = document.querySelector('.he.big')?.textContent.trim();
    const bank = [...document.querySelectorAll('.bank .wtile')].map(b => b.textContent.trim());
    const key = a => [...a].sort().join('|');
    const it = (D.talk || []).find(x => x.type === 'build' && x.he === he && key(x.tiles) === key(bank))
      || (D.talk || []).find(x => x.type === 'build' && key(x.tiles) === key(bank));
    if (!it) throw new Error('buildOne item not found in D.talk for: ' + he);
    const valid = new Set(it.ans.map(norm));
    if (right) {
      if (valid.has(norm(it.tiles.join(' ')))) return it.tiles;
      const pool = [...it.tiles], out = [];
      for (const tok of norm(it.ans[0]).split(' ')) {
        const idx = pool.findIndex(t => norm(t) === tok);
        if (idx < 0) throw new Error('cannot reconstruct buildOne right order for ' + it.id);
        out.push(pool.splice(idx, 1)[0]);
      }
      return out;
    }
    const cands = [[...it.tiles].reverse()];
    for (let i = 1; i < it.tiles.length; i++) cands.push([...it.tiles.slice(i), ...it.tiles.slice(0, i)]);
    for (let i = 0; i < it.tiles.length - 1; i++) { const a = [...it.tiles]; [a[i], a[i + 1]] = [a[i + 1], a[i]]; cands.push(a); }
    const wrong = cands.find(a => !valid.has(norm(a.join(' '))));
    if (!wrong) throw new Error('no wrong tile order found for ' + it.id);
    return wrong;
  }, wantRight);
}
async function clickTiles(page, seq) {
  for (const piece of seq) {
    const hit = await page.evaluate(p => { const b = [...document.querySelectorAll('.bank .wtile:not([disabled])')].find(x => x.textContent.trim() === p); if (!b) return false; b.click(); return true; }, piece);
    if (!hit) throw new Error('buildOne tile not found: ' + piece);
    await sleep(30);
  }
  return true;
}
const RIGHT = {   // a RIGHT answer on the same screen after the wrong one; each must produce ✓ (or ✅ in typing) + a "נכון/זוג" announcement
  choice: async page => { await page.waitForSelector('.opts .opt:not([disabled])', { timeout: 4000 }); return choiceRight(page); },
  match: async page => { await page.waitForSelector('.encol button:not([disabled]):not(.miss)', { timeout: 4000 }); await sleep(700); return page.evaluate(() => { const e = [...document.querySelectorAll('.encol button:not([disabled])')].find(x => !x.classList.contains('matched')); const hb = e && [...document.querySelectorAll('.hecol button:not([disabled])')].find(x => x.w.n === e.w.n); if (!hb) return false; e.click(); hb.click(); return true; }); },
  memory: async page => { await sleep(1500); return page.evaluate(() => { const c = [...document.querySelectorAll('.mcard:not(.matched):not(.open)')]; for (const a of c) { const b = c.find(x => x !== a && x.c.w.n === a.c.w.n); if (b) { a.click(); b.click(); return true; } } return false; }); },
  scramble: async page => { await sleep(1700); await page.waitForSelector('.bank button:not([disabled])', { timeout: 4000 });
    const seq = await page.evaluate(async () => { const { D, scrambleWord, phraseTiles } = await import('./js/data.js'); const bank = [...document.querySelectorAll('.bank button')].map(b => b.textContent.trim()); const key = a => [...a].sort().join('|'); const txt = document.querySelector('.game').textContent;
      const cands = [...D.byN.values()].map(w => { const sw = scrambleWord(w), pt = phraseTiles(w); return sw && key([...sw]) === key(bank) ? [w, [...sw]] : pt && key(pt) === key(bank) ? [w, pt] : null; }).filter(Boolean);
      const hit = cands.find(([w]) => txt.includes(w.he)) || cands[0]; return hit ? hit[1] : null; });
    if (!seq) return false;
    for (const piece of seq) { await page.evaluate(p => { const b = [...document.querySelectorAll('.bank button:not([disabled])')].find(x => x.textContent.trim() === p); b?.click(); }, piece); await sleep(60); }
    return true; },
  build: async page => {
    await page.waitForFunction(() => {
      const line = document.querySelector('.slots.words');
      const all = document.querySelectorAll('.bank .wtile');
      const en = document.querySelectorAll('.bank .wtile:not([disabled])');
      return line && !line.classList.contains('miss') && all.length > 0 && en.length === all.length;
    }, { timeout: 4000 });
    return clickTiles(page, await buildSeq(page, true));
  },
  typing: async page => { await sleep(300); return page.evaluate(async () => { const { D } = await import('./js/data.js'); const he = document.querySelector('.he.big')?.textContent.trim(); const w = [...D.byN.values()].find(x => x.he === he); if (!w) return false; const inp = document.querySelector('input.typein'); inp.value = w.en.split(/\s*(?:\/|\bor\b)\s*/)[0]; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; }); },
};
const GAMES = {
  choice: async page => { await page.waitForSelector('.opts .opt', { timeout: 5000 }); await sleep(200); return choiceWrong(page); },
  match: async page => { await page.waitForSelector('.encol button', { timeout: 5000 }); return page.evaluate(() => { const e = document.querySelector('.encol button:not([disabled])'); const hb = [...document.querySelectorAll('.hecol button:not([disabled])')].find(x => x.w.n !== e.w.n); e.click(); hb.click(); return true; }); },
  memory: async page => { await page.waitForSelector('.mcard', { timeout: 5000 }); return page.evaluate(() => { const c = [...document.querySelectorAll('.mcard')]; const a = c[0]; const b = c.find(x => x !== a && x.c.w.n !== a.c.w.n); a.click(); b.click(); return true; }); },
  scramble: async page => { // fill the slots in an order; if that happened to be right, the next word gets the opposite order
    for (let round = 0; round < 4; round++) {
      await page.waitForSelector('.bank button:not([disabled])', { timeout: 5000 });
      for (let k = 0; k < 40; k++) { const left = await page.evaluate(rev => { const b = [...document.querySelectorAll('.bank button:not([disabled])')]; if (!b.length) return 0; (rev ? b[b.length - 1] : b[0]).click(); return b.length; }, round % 2 === 0); if (!left) break; await sleep(60); }
      await sleep(200); if (await page.$('.mark.no')) return true; await sleep(1500);
    } return true; },
  build: async page => {
    await page.waitForSelector('.slots.words', { state: 'attached', timeout: 5000 });
    await page.waitForSelector('.bank .wtile:not([disabled])', { timeout: 5000 });
    return clickTiles(page, await buildSeq(page, false));
  },
  typing: async page => { await page.waitForSelector('input.typein', { timeout: 5000 }); await page.fill('input.typein', 'qqqzzz'); await page.keyboard.press('Enter'); return true; },
};
const CASES = [
  [3, 'pics', 'choice'], [4, 'listen', 'choice'], [4, 'match', 'match'], [4, 'memory', 'memory'], [4, 'scramble', 'scramble'],
  [5, 'fill', 'choice'], [9, 'study:talk:choice', 'choice'], [9, 'study:talk:build', 'build'], [9, 'study:reading/0', 'choice'],
  [10, 'forms', 'choice'], [10, 'blitz', 'choice'], [4, 'boss', 'choice'], [11, 'boss', 'choice'],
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
      const talkFilter = game === 'study:talk:choice' ? 'dialog' : game === 'study:talk:build' ? 'build' : null;
      try {
        if (talkFilter) {
          await page.evaluate(async t => {
            const { D } = await import('./js/data.js');
            if (!D._talkOrig) D._talkOrig = D.talk;
            const sub = D._talkOrig.filter(x => x.type === t);
            if (sub.length < 2) throw new Error(`D.talk has <2 items of type ${t}`);
            D.talk = sub;
          }, talkFilter);
        }
        await open(page, '/' + route);
        if (game === 'study:talk:choice') await page.waitForSelector('.dialog', { timeout: 5000 });
        if (game.startsWith('study:reading')) await page.waitForSelector('.passage', { timeout: 5000 });
        await page.evaluate(() => { const f = document.getElementById('feedback'); if (f) f.textContent = ''; });
        await GAMES[kind](page); await sleep(kind === 'scramble' ? 250 : 120);
        const s = await state(page);
        ok(s.no > 0 && /^(לא|התשובה)/.test(s.live), `g${g} ${game}: wrong → ✕ mark + announcement ${JSON.stringify(s)}`);
        if (kind === 'choice') { await sleep(1600); await page.waitForSelector('.opts .opt:not([disabled])', { timeout: 4000 }); await sleep(100); }   // next question ready (fails loudly if not)
        const okBefore = (await state(page)).okm; await page.evaluate(() => { const f = document.getElementById('feedback'); if (f) f.textContent = ''; });
        const did = await RIGHT[kind](page); await sleep(kind === 'scramble' ? 250 : 150);
        const r = await state(page);
        ok(did && (kind === 'typing' ? /✅/.test(r.live) && !r.no : r.okm > okBefore && /^(נכון|זוג)/.test(r.live)), `g${g} ${game}: right → ${kind === 'typing' ? '✅ + answer' : '✓ mark + "נכון"'} ${JSON.stringify(r)}`);
        if (kind === 'choice') {
          const fl = await page.evaluate(() => [...document.querySelectorAll('.floaty')].map(f => { const r = f.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }));
          ok(fl.every(([l, t, r, b]) => l >= 0 && t >= 0 && r <= innerWidthOf(page) && b <= 844), `g${g} ${game}: +XP floaty stays inside the viewport ${JSON.stringify(fl)}`);
        }
      } catch (e) { errs.push(`FAIL g${g} ${game}: ${e.message.split('\n')[0]}`); }
      finally {
        if (talkFilter) await page.evaluate(async () => { const { D } = await import('./js/data.js'); if (D._talkOrig) { D.talk = D._talkOrig; delete D._talkOrig; } }).catch(() => {});
      }
    }
    await ctx.close();
  }
  await b.close();
  console.log(log.join('\n')); console.log(errs.join('\n'));
  console.log(`\nTEST_FEEDBACK ${errs.length ? 'FAIL' : 'PASS'} pass=${log.length} fail=${errs.length}`);
  process.exit(errs.length ? 1 : 0);
})();
