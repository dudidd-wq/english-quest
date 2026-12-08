#!/usr/bin/env node
// Records the gameplay rules (theme(), pace, practiceFor, missionPool, map shortcuts) per grade so eq-4.0.0 can prove the skin did not change gameplay.
// OUT=file node tools/v4/gameplay_snapshot.js   (EQ_URL = server of the build under test)
const fs = require('fs'); const { BASE, launch, onboard } = require('./common');
const GR = [1, 2, 3, 4, 6, 7, 8, 11, 12, 131, 132, 133, 134];
(async () => {
  const b = await launch(); const out = {};
  for (const g of GR) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
    await onboard(page, g);
    out[g] = await page.evaluate(async () => {
      const G = await import('./js/games.js'); const d = await import('./js/data.js'); const s = await import('./js/store.js');
      const n = d.D.stages.length, idx = [0, 1, 2, 3, Math.floor(n / 2), n - 1];
      return { track: s.S.profile.track, theme: d.themeOf(s.S.profile.grade), pace: G.pace(), stages: n,
        practice: idx.map(i => G.practiceFor(i)), pool: idx.map(i => G.missionPool(i)),
        mapShortcuts: [...document.querySelectorAll('.bagrow button')].map(x => x.textContent.replace(/[^\u0590-\u05ff ]/g, '').trim()),
        nodes: document.querySelectorAll('button.node').length, worlds: document.querySelectorAll('section.world').length };
    });
    console.log(g, JSON.stringify(out[g]).slice(0, 200));
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(process.env.OUT || 'gameplay.json', JSON.stringify(out, null, 1));
})();
