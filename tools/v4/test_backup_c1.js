#!/usr/bin/env node
// PLAN §13 / backup.js C1 fix: a post-12 C1 player survives backup code → wipe → restore with profile.level === 'c1' and tracks.c1 progress;
// and "undo restore" goes through the accessible ask() dialog (no confirm()). EQ_URL=... node tools/v4/test_backup_c1.js
const { BASE, sleep, launch, onboard, wipe } = require('./common');
const errs = [], log = []; const ok = (c, m) => { (c ? log : errs).push((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
  page.on('pageerror', e => errs.push('FAIL pageerror ' + e.message)); page.on('dialog', d => { errs.push('FAIL native dialog ' + d.type()); d.dismiss(); });
  await onboard(page, 134);
  const before = await page.evaluate(async () => { const s = await import('./js/store.js'); s.T('c1').words[123456] = { b: 2, due: 99999, ok: 3, bad: 1, seen: 1 }; s.S.xp = 321; s.save(true);
    return { level: s.S.profile.level, track: s.S.profile.track }; });
  ok(before.level === 'c1' && before.track === 'c1', 'C1 player created ' + JSON.stringify(before));
  const code = await page.evaluate(async () => (await import('./js/backup.js')).makeCode());
  await wipe(page); await page.goto(BASE + '/#/', { waitUntil: 'networkidle' });
  const after = await page.evaluate(async c => { const B = await import('./js/backup.js'); const bk = await B.readCode(c); await B.applyBackup(bk, 'replace'); const s = await import('./js/store.js');
    return { level: s.S.profile?.level, track: s.S.profile?.track, xp: s.S.xp, w: s.T('c1').words[123456] || null }; }, code);
  ok(after.level === 'c1' && after.track === 'c1' && after.xp === 321 && after.w && after.w.ok === 3, 'C1 restore keeps level, track and c1 progress ' + JSON.stringify(after));
  await page.goto(BASE + '/#/parent'); await page.waitForSelector('.gatebox, .kpis');
  if (await page.$('.gatebox')) { const a = await page.locator('.gatebox .big').textContent(); const [x, y] = a.match(/\d+/g).map(Number); await page.fill('.gatebox input', String(x * y)); await page.click('.gatebox .btn.primary'); await page.waitForSelector('.kpis'); }
  await sleep(500);
  const undo = page.locator('button', { hasText: 'ביטול השחזור האחרון' });
  if (await undo.count()) {
    await undo.first().click(); await sleep(250);
    const d = await page.evaluate(() => { const w = document.querySelector('.sheet.ask[role=dialog]'); return w ? { ok: !!w.querySelector('[data-ok]'), cancel: !!w.querySelector('[data-cancel]') } : null; });
    ok(d && d.ok && d.cancel, 'undo restore asks in an accessible dialog ' + JSON.stringify(d));
    await page.click('.sheet [data-cancel]'); await sleep(200); ok(!(await page.$('.sheet')), 'cancel closes the dialog');
  } else errs.push('FAIL undo-restore button not shown in the parent area after a restore');
  await b.close();
  console.log(log.join('\n')); console.log(errs.join('\n'));
  console.log(`\nTEST_BACKUP_C1 ${errs.length ? 'FAIL' : 'PASS'} pass=${log.filter(x => x.startsWith('PASS')).length} fail=${errs.length}`); process.exit(errs.length ? 1 : 0);
})();
