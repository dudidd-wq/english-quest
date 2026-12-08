#!/usr/bin/env node
// negative controls for tools/v4/audit.js: the contrast probe must FAIL known-bad fixtures (low-contrast text below the fold, text covered by a
// badge, low-contrast icon) and PASS a good fixture that contains emoji. Run: node tools/v4/audit_selftest.js
process.env.SHOTS = '0'; process.env.OUT = process.env.OUT || '/tmp/eq-audit-selftest';
const { launch, sleep } = require('./common'); const { probe } = require('./audit');
const sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="i-x" viewBox="0 0 24 24"><rect width="24" height="24" fill="currentColor"/></symbol></svg>';
const page0 = body => `<!doctype html><html dir="rtl"><head><style>body{margin:0;font:16px/1.4 sans-serif;background:#fff;color:#111}.screen{padding:16px}</style></head><body>${sprite}<div class="screen">${body}</div></body></html>`;
const FIX = [
  ['good-with-emoji', true, '<p>🔥 טקסט תקין עם אמוג׳י 🎉 good text</p><button style="color:#111;background:#fff;border:2px solid #333;padding:10px">כפתור</button>'],
  ['low-below-fold', false, '<div style="height:2400px">ראש העמוד</div><p style="color:#c8c8c8">טקסט חלש בתחתית</p>'],
  ['covered-by-badge', false, '<div style="position:relative;width:220px;padding:10px;border:2px solid #333"><span style="font-size:18px">performance text</span><span style="position:absolute;top:8px;right:6px;width:40px;height:26px;border-radius:13px;background:#b00"></span></div>'],
  ['low-icon', false, '<p>אייקון <svg class="ic" width="24" height="24" style="color:#e6e6e6"><use href="#i-x"/></svg></p>'],
];
(async () => {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const page = await ctx.newPage(); let bad = 0;
  for (const [name, clean, body] of FIX) {
    await page.setContent(page0(body)); await sleep(100);
    const f = (await probe(page, name)).filter(x => ['contrast', 'text-overlap'].includes(x.k));
    const pass = clean ? f.length === 0 : f.length > 0; if (!pass) bad++;
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name}: expected ${clean ? 'no findings' : 'a finding'} → ${JSON.stringify(f.map(x => [x.k, x.v, x.txt, x.scrollY || 0]))}`);
  }
  await b.close(); console.log(`\nAUDIT_SELFTEST ${bad ? 'FAIL' : 'PASS'}`); process.exit(bad ? 1 : 0);
})();
