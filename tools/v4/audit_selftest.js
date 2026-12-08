#!/usr/bin/env node
// negative controls for tools/v4/audit.js: the contrast/overlap probes must FAIL known-bad fixtures (low-contrast text below the fold
// and at 15,000 px, text covered by a badge at edge/centre or fully covered, low-contrast icon) and PASS a good fixture with emoji.
// Run: node tools/v4/audit_selftest.js
const os = require('os'); const path = require('path');
process.env.SHOTS = '0'; process.env.OUT = process.env.OUT || path.join(os.tmpdir(), 'eq-audit-selftest');
const { launch, sleep } = require('./common'); const { probe } = require('./audit');
const sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="i-x" viewBox="0 0 24 24"><rect width="24" height="24" fill="currentColor"/></symbol></svg>';
const page0 = body => `<!doctype html><html dir="rtl"><head><style>body{margin:0;font:16px/1.4 sans-serif;background:#fff;color:#111}.screen{padding:16px}</style></head><body>${sprite}<div class="screen">${body}</div></body></html>`;
const FIX = [
  ['good-with-emoji', true, '<p>🔥 טקסט תקין עם אמוג׳י 🎉 good text</p><button style="color:#111;background:#fff;border:2px solid #333;padding:10px">כפתור</button>'],
  ['low-below-fold', false, '<div style="height:2400px">ראש העמוד</div><p style="color:#c8c8c8">טקסט חלש בתחתית</p>', 'contrast'],
  ['covered-by-badge', false, '<div style="position:relative;width:220px;padding:10px;border:2px solid #333"><span style="font-size:18px">performance text</span><span style="position:absolute;top:8px;right:6px;width:40px;height:26px;border-radius:13px;background:#b00"></span></div>', 'text-overlap'],
  ['low-icon', false, '<p>אייקון <svg class="ic" width="24" height="24" style="color:#e6e6e6"><use href="#i-x"/></svg></p>', 'contrast'],
  ['low-at-15000px', false, '<div style="height:15000px">ראש העמוד הארוך</div><p style="color:#c8c8c8">טקסט חלש בתחתית 15000</p>', 'contrast'],
  ['covered-at-centre', false, '<div style="position:relative;width:180px;height:44px;display:flex;align-items:center;justify-content:center;border:2px solid #333"><span style="font-size:18px">centre badge</span><span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:50px;height:30px;border-radius:8px;background:#b00"></span></div>', 'text-overlap'],
  ['fully-covered', false, '<div style="position:relative;width:220px;padding:10px;border:2px solid #333"><span style="font-size:18px">fully hidden text</span><div style="position:absolute;inset:0;background:#222"></div></div>', 'text-overlap'],
];
(async () => {
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const page = await ctx.newPage(); let bad = 0;
  for (const [name, clean, body, expectKind] of FIX) {
    await page.setContent(page0(body)); await sleep(100);
    const f = (await probe(page, name)).filter(x => ['contrast', 'text-overlap'].includes(x.k));
    const pass = clean ? f.length === 0 : (expectKind ? f.some(x => x.k === expectKind) : f.length > 0); if (!pass) bad++;
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name}: expected ${clean ? 'no findings' : expectKind || 'a finding'} → ${JSON.stringify(f.map(x => [x.k, x.v, x.txt, x.scrollY || 0]))}`);
  }
  await b.close(); console.log(`\nAUDIT_SELFTEST ${bad ? 'FAIL' : 'PASS'}`); process.exit(bad ? 1 : 0);
})();
