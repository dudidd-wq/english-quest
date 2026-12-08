#!/usr/bin/env node
// eq-4.0.0 visual audit: screenshots + layout checks + contrast checks over viewports × profiles × screens.
// env: EQ_URL, OUT (dir), VP (m320,m360,m390,t768,d1280), GRADES (1,4,6,8,11,131), SCHEME (light|dark), BIG=1, RM=1, ZOOM=1 (200%: 640px css @2x with root 200%),
//      SPACING=1 (WCAG 1.4.12 text-spacing), SHOTS=0 to skip screenshots, CHECK=layout,contrast (default both), SCREENS=map,stage,... (default all)
const fs = require('fs'); const path = require('path');
const { BASE, sleep, launch, onboard, wipe, HE, LEVEL } = require('./common');
const OUT = process.env.OUT || '/tmp/eq-audit'; fs.mkdirSync(OUT, { recursive: true });
const VPS = {
  m320: { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  m360: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  m390: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  t768: { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  d1280: { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 },
};
const ONLYVP = (process.env.VP || 'm360,m390,t768,d1280').split(',');
const GR = (process.env.GRADES || '1,4,6,8,11,131').split(',').map(Number);
const CHECK = (process.env.CHECK || 'layout,contrast').split(',');
const SHOTS = process.env.SHOTS !== '0';
const SCREENS = process.env.SCREENS ? process.env.SCREENS.split(',') : null;
const want = s => !SCREENS || SCREENS.includes(s);
const tag = [process.env.SCHEME === 'dark' ? 'dark' : '', process.env.BIG === '1' ? 'big' : '', process.env.RM === '1' ? 'rm' : '', process.env.ZOOM === '1' ? 'zoom' : '', process.env.SPACING === '1' ? 'sp' : ''].filter(Boolean).join('-');
const findings = []; const errors = []; let screensChecked = 0;

// ---------- in-page checks ----------
function layoutProbe() {
  const out = []; const vw = innerWidth, vh = innerHeight;
  const de = document.scrollingElement; if (de.scrollWidth > vw + 1) out.push({ k: 'hscroll', v: de.scrollWidth - vw });
  const vis = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; return !el.closest('[hidden],[aria-hidden="true"] .sr-only'); };
  const desc = el => (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' "' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30) + '"');
  // targets
  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])')) {
    if (!vis(el)) continue; if (el.closest('.sr-only')) continue;
    if (el.tagName === 'A' && el.closest('p, li, td') && !el.closest('nav')) continue;   // inline links in text: WCAG 2.5.8 exception
    const r = el.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) out.push({ k: 'target', v: Math.round(r.width) + 'x' + Math.round(r.height), el: desc(el) });
  }
  // min font size
  const seen = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const t = tw.currentNode; if (!t.textContent.trim()) continue; const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    if (el.closest('svg, .sr-only, #feedback, noscript, script, style')) continue; if (!vis(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 11.95) out.push({ k: 'font', v: fs.toFixed(1), el: desc(el) }); }
  return out;
}
async function obscuredProbe(page) {
  // last focusable item in the screen scrolled to the end must not be covered by fixed/sticky chrome
  return page.evaluate(async () => {
    const out = []; const items = [...document.querySelectorAll('.screen button, .screen a[href], .screen input, .screen summary')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('.hud, nav, .mapbar, .shead'); });
    const last = items[items.length - 1]; if (!last) return out;
    last.scrollIntoView({ block: 'end', behavior: 'instant' }); await new Promise(r => setTimeout(r, 120));
    const r = last.getBoundingClientRect(); const pts = [[r.left + r.width / 2, r.top + 4], [r.left + r.width / 2, r.bottom - 4]];
    for (const [x, y] of pts) { if (y < 0 || y > innerHeight) { out.push({ k: 'obscured', v: 'offscreen', el: last.className }); break; } const top = document.elementFromPoint(x, y); if (top && top !== last && !last.contains(top)) { out.push({ k: 'obscured', v: (top.className || top.tagName) + '', el: (last.className || last.tagName) + ' "' + last.textContent.trim().slice(0, 20) + '"' }); break; } }
    window.scrollTo(0, 0); return out;
  });
}
// contrast: collect text elements + their colour, hide all text, screenshot, sample background in each text box
async function contrastProbe(page) {
  const still = await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });   // measure rects and pixels in the same, settled layout
  await sleep(30);
  const items = await page.evaluate(() => {
    const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    const out = []; const seen = new Set(); const dpr = devicePixelRatio || 1;
    const pe = document.createElement('style'); pe.textContent = '*{pointer-events:auto!important}'; document.head.append(pe);   // hit-testing must also see pointer-events:none text (floaty, bubbles)
    const chrome = e => { for (let p = e; p && p.nodeType === 1; p = p.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(p).position)) return true; return false; };   // fixed/sticky chrome (nav, HUD, mapbar)
    // sample points (CSS px) on a grid over the text's line boxes; a point is VALID only if the text's own element is what is painted there
    // (explicit exclusions instead of a percentile): emoji glyphs (painted in colour even with transparent text), other elements on top
    // (counted → 'text-overlap' finding), fixed nav/HUD on top (reported by the obscured probe), points outside the viewport.
    const pointsFor = (el, rects, skip = [], inFixed = false) => { const pts = []; let over = 0, tot = 0;
      for (const [x, y, w, h] of rects) { const st = Math.max(1 / dpr, Math.min(w, h) / 6);
        for (let py = y + st / 2; py < y + h; py += st) for (let px = x + st / 2; px < x + w; px += st) {
          if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) continue; if (skip.some(r => px >= r.left && px < r.right && py >= r.top && py < r.bottom)) continue;
          const hit = document.elementFromPoint(px, py); tot++;
          if (hit && (hit === el || el.contains(hit) || hit.contains(el))) pts.push([px, py]); else if (hit && chrome(hit) && !inFixed) continue; else if (Math.abs(py - (y + h / 2)) < h * 0.3) over++;   // overlap counts only in the glyph band; the half-leading rows may touch the neighbouring line
        } }
      return { pts, over, tot }; };
    const EMO = /\p{Extended_Pictographic}\uFE0F?/gu;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) { const t = tw.currentNode; const txt = t.textContent.trim(); if (!txt) continue; if (!/[\p{L}\p{N}]/u.test(txt)) continue; const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
      if (el.closest('svg, .sr-only, #feedback, noscript, script, style, option')) continue;
      const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none') continue;
      let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.05) continue;
      const rg = document.createRange(); rg.selectNodeContents(t); const rects = [...rg.getClientRects()].filter(r => r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth); if (!rects.length) continue;
      const c = parse(s.color); const fill = s.webkitTextFillColor && parse(s.webkitTextFillColor);
      if (!c || (fill && fill[3] === 0)) { out.push({ el: el.tagName + '.' + el.className, txt: txt.slice(0, 24), gradientText: true }); continue; }
      const fs = parseFloat(s.fontSize), bold = +s.fontWeight >= 700; const large = fs >= 24 || (bold && fs >= 18.66);
      const disabled = !!el.closest('button:disabled, [aria-disabled="true"] .__never');
      const emo = []; for (const m of t.textContent.matchAll(EMO)) { const er = document.createRange(); er.setStart(t, m.index); er.setEnd(t, m.index + m[0].length); emo.push(...er.getClientRects()); }
      const crop = rects.map(r => { const lh = parseFloat(s.lineHeight); return lh > 0 && lh < r.height ? [r.left, r.top + (r.height - lh) / 2, r.width, lh] : [r.left, r.top, r.width, r.height]; });   // range rects use the font's content area; crop to the line box so tight line-height text is not sampled on its own border
      const P = pointsFor(el, crop, emo, !!el.closest('nav.bottom, .hud'));
      out.push({ pts: P.pts, over: P.over, tot: P.tot, inFixed: !!el.closest('nav.bottom, .hud'), el: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''), txt: txt.slice(0, 24), color: c, op, large, disabled, rect: crop[0] });
    }
    for (const el of document.querySelectorAll('.floaty, .gradebtn.on')) for (const pe of ['::before', '::after']) {   // generated text (content: attr()/string)
      const ps = getComputedStyle(el, pe); const c = ps.content; if (!c || c === 'none' || c === 'normal') continue; const txt = c.startsWith('attr(') ? '' : c.replace(/^["']|["']$/g, ''); const tx = txt || el.getAttribute('data-t') || '';
      if (!/[\p{L}\p{N}]/u.test(tx)) continue; const r = el.getBoundingClientRect(); if (!r.width || r.bottom <= 0 || r.top >= innerHeight) continue; const col = parse(ps.color); if (!col) continue;
      const fs = parseFloat(ps.fontSize), large = fs >= 24 || (+ps.fontWeight >= 700 && fs >= 18.66);
      out.push({ el: el.tagName.toLowerCase() + '.' + el.className.split(' ')[0] + pe, txt: tx.slice(0, 24), color: col, op: 1, large, rect: [r.left, r.top, r.width, r.height], ...(() => { const P = pointsFor(el, [[r.left + 6, r.top + 3, r.width - 12, r.height - 6]]); return { pts: P.pts, over: 0, tot: P.tot }; })() });
    }
    for (const sv of document.querySelectorAll('svg.ic')) { // non-text contrast: icons (currentColor) against what is under them, ≥ 3:1
      if (sv.closest('.sr-only, [hidden]')) continue; const r = sv.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, r.top + r.height / 2)); if (hit && !sv.contains(hit) && !hit.contains(sv) && hit !== sv.parentElement) continue;
      const cs = getComputedStyle(sv); if (cs.visibility === 'hidden' || cs.display === 'none') continue; let op = 1; for (let e = sv; e && e.nodeType === 1; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.05) continue;
      const c = parse(cs.color); if (!c) continue;
      out.push({ el: 'svg.ic>' + (sv.querySelector('use')?.getAttribute('href') || ''), txt: (sv.parentElement.getAttribute('aria-label') || sv.parentElement.textContent || '').trim().slice(0, 24), color: c, op, large: true, icon: true, disabled: !!sv.closest('button:disabled'),
        inFixed: !!sv.closest('nav.bottom, .hud'), rect: [r.left, r.top, r.width, r.height], pts: pointsFor(sv, [[r.left + r.width * .2, r.top + r.height * .2, r.width * .6, r.height * .6]], [], !!sv.closest('nav.bottom, .hud')).pts, over: 0, tot: 1 });
    }
    pe.remove(); return out;
  });
  const style = await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important} ::placeholder{color:transparent!important}' });
  await sleep(60);
  const buf = await page.screenshot({ animations: 'disabled' });
  await page.evaluate(el => el.remove(), style);
  const covers = await page.evaluate(() => [...document.querySelectorAll('nav.bottom, .hud')].filter(e => ['fixed', 'sticky'].includes(getComputedStyle(e).position)).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  const { PNG } = require(process.env.PNGJS || '/workspace/english-quest-visual/node_modules/pngjs');
  const png = PNG.sync.read(buf); const dpr = png.width / (await page.evaluate(() => innerWidth));
  const lum = (r, g, b) => { const f = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const res = []; const vh = await page.evaluate(() => innerHeight);
  for (const it of items) {
    if (it.gradientText) { res.push({ k: 'gradient-text', el: it.el, txt: it.txt }); continue; }
    if (it.disabled) continue;
    const need = it.large ? 3 : 4.5;
    if (it.tot >= 8 && it.over / it.tot > 0.15 && it.rect[1] >= 0 && it.rect[1] + it.rect[3] <= vh) res.push({ k: 'text-overlap', v: Math.round(100 * it.over / it.tot) + '%', el: it.el, txt: it.txt, rect: it.rect.map(Math.round) });   // something else is painted over the text   // text cut by the viewport edge is judged on the next page of the scan
    let worst = Infinity;
    for (const [x, y] of it.pts) {   // the WORST valid sample (no percentile): text is transparent in this shot, so every valid sample is the real backdrop
      const px = Math.floor(x * dpr), py = Math.floor(y * dpr); if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue; const i = (py * png.width + px) * 4;
      const br = png.data[i], bg = png.data[i + 1], bb = png.data[i + 2];
      const a = it.color[3] * it.op; const tr = it.color[0] * a + br * (1 - a), tg = it.color[1] * a + bg * (1 - a), tb = it.color[2] * a + bb * (1 - a);
      const L1 = lum(tr, tg, tb), L2 = lum(br, bg, bb); worst = Math.min(worst, (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05));
    }
    if (worst < need) res.push({ k: 'contrast', v: worst.toFixed(2), need, el: it.el, txt: it.txt, rect: it.rect.map(Math.round) });
  }
  const ctrls = await page.evaluate(() => {
    const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    return [...document.querySelectorAll('input:not([type=hidden]), textarea, select')].map(e => { const t = e; const r = t.getBoundingClientRect(); const s = getComputedStyle(t, e.matches('[role=switch]') ? '::before' : null);   // the switch is drawn by its ::before track
      if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || s.visibility === 'hidden' || s.display === 'none' || (e.type === 'checkbox' && !e.matches('[role=switch]') && getComputedStyle(e).opacity === '0')) return null;
      const bw = parseFloat(s.borderTopWidth) || 0; const sw = e.matches('[role=switch]'), tr = sw ? [r.left + parseFloat(s.left || 0), r.top + parseFloat(s.top || 0), r.left + parseFloat(s.left || 0) + parseFloat(s.width), r.top + parseFloat(s.top || 0) + parseFloat(s.height)] : null; return { el: t.tagName.toLowerCase() + '.' + String(t.className).trim().split(/\s+/).join('.'), bd: bw >= 1 && s.borderTopStyle !== 'none' ? parse(s.borderTopColor) : null, bg: s.backgroundImage === 'none' ? parse(s.backgroundColor) : null, r: tr || [r.left, r.top, r.right, r.bottom] }; }).filter(Boolean);
  });
  for (const c of ctrls) {
    const adj = []; for (const [x, y] of [[(c.r[0] + c.r[2]) / 2, c.r[1] - 4], [(c.r[0] + c.r[2]) / 2, c.r[3] + 4], [c.r[0] - 4, (c.r[1] + c.r[3]) / 2], [c.r[2] + 4, (c.r[1] + c.r[3]) / 2]]) {
      const px = Math.round(x * dpr), py = Math.round(y * dpr); if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue; if (covers.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b)) continue; const i = (py * png.width + px) * 4; adj.push([png.data[i], png.data[i + 1], png.data[i + 2]]); }
    if (!adj.length) continue;
    const vs = col => col && col[3] > 0.99 ? Math.min(...adj.map(a => { const L1 = lum(...col.slice(0, 3)), L2 = lum(...a); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); })) : 0;
    const best = Math.max(vs(c.bd), vs(c.bg));
    if (best < 3) res.push({ k: 'non-text', v: best.toFixed(2), need: 3, el: c.el, txt: 'control boundary' });
  }
  await page.evaluate(el => el.remove(), still).catch(() => {});
  return res;
}
async function check(page, name, wait = 500) {
  screensChecked++;
  await sleep(wait);
  if (SHOTS) await page.screenshot({ path: path.join(OUT, name + '.png') });
  const f = [];
  if (CHECK.includes('layout')) { f.push(...await page.evaluate(layoutProbe)); f.push(...await obscuredProbe(page)); }
  if (CHECK.includes('contrast')) {   // the whole document, not just the first viewport: scan overlapping viewports (0.85×ih) to the actual end, report each finding once
    const MAX_POS = 80;
    const [sh, ih, y0] = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight, scrollY]);
    const maxY = Math.max(0, sh - ih), step = Math.max(1, ih * 0.85), ys = [y0];
    let truncated = false;
    if (maxY > 1) {
      const targets = [];
      for (let y = 0; y < maxY; y += step) targets.push(Math.round(y));
      if (targets[targets.length - 1] < maxY) targets.push(Math.round(maxY));
      for (const y of targets) {
        if (Math.abs(y - y0) <= 1) continue;
        if (ys.length >= MAX_POS) { truncated = true; break; }
        ys.push(y);
      }
    }
    if (truncated) errors.push(`${name} incomplete coverage: document ${sh}px exceeded ${MAX_POS} viewports`);
    const seen = new Set();
    for (const y of ys) { if (y !== y0) { await page.evaluate(v => window.scrollTo(0, v), y); await sleep(80); }
      for (const x of await contrastProbe(page)) { const k = x.k + '|' + x.el + '|' + x.txt; if (!seen.has(k)) { seen.add(k); f.push(y !== y0 ? { ...x, scrollY: y } : x); } } }
    if (ys.length > 1) await page.evaluate(v => window.scrollTo(0, v), y0);
  }
  for (const x of f) findings.push({ screen: name, ...x });
}
// ---------- navigation ----------
async function solve(page, ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await page.evaluate(() => { const q = s => [...document.querySelectorAll(s)]; if (document.querySelector('.rbox')) return 'done';
      const opts = q('.opts .opt:not([disabled])'); if (opts.length) { (opts.find(b => b._ok) || opts[0]).click(); return 'o'; }
      const tiles = q('button.tile:not([disabled])'); if (tiles.length) { const e = tiles.find(t => t.side === 'en'); const hh = e && tiles.find(t => t.side === 'he' && t.w.n === e.w.n); if (e && hh) { e.click(); hh.click(); return 'm'; } }
      const mc = q('button.mcard:not(.open):not(.matched)'); if (mc.length) { const a = mc[0], b = mc.find(x => x !== a && x.c.w.n === a.c.w.n); a.click(); b && b.click(); return 'mem'; }
      const intro = document.querySelector('.intro .navbtns .btn.primary'); if (intro) { intro.click(); return 'i'; }
      const card = document.querySelector('.card.flash:not(.flipped)'); if (card) { card.click(); return 'f'; }
      const knew = document.querySelector('.q .navbtns .btn.big.primary'); if (knew) { knew.click(); return 'k'; }
      const typ = document.querySelector('input.typein'); if (typ) { document.querySelector('.q .navbtns .btn.ghost')?.click(); return 't'; }
      const bank = q('.bank button:not([disabled])'); if (bank.length) { bank.forEach(b => b.click()); return 'b'; }
      const heart = document.querySelector('.modal .btn.ghost'); if (heart) { heart.click(); return 'h'; }
      return 'w'; }).catch(() => 'w');
    if (s === 'done') return true; await sleep(s === 'w' ? 250 : 120);
  }
  return false;
}
async function run(browser, vp, grade, first) {
  const o = { ...VPS[vp], locale: 'he-IL', reducedMotion: process.env.RM === '1' ? 'reduce' : 'no-preference', colorScheme: process.env.SCHEME === 'dark' ? 'dark' : 'light' };
  if (process.env.ZOOM === '1') { o.viewport = { width: Math.round(o.viewport.width / 2), height: Math.round(o.viewport.height / 2) }; o.deviceScaleFactor = 2; }
  const ctx = await browser.newContext(o); const page = await ctx.newPage(); const P = `${vp}${tag ? '-' + tag : ''}-g${grade}`;
  page.on('pageerror', e => errors.push(P + ' PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url || '')) errors.push(P + ' console ' + m.text()); });
  page.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) errors.push(P + ' THIRD-PARTY ' + u); });
  const css = [process.env.SPACING === '1' ? '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important} p{margin-bottom:2em!important}' : ''].join('');
  if (css) await ctx.addInitScript(c => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = c; document.head.append(s); }); }, css);
  await page.goto(BASE + '/manifest.webmanifest'); await wipe(page);
  if (process.env.BIG === '1' || process.env.ZOOM === '1') await page.evaluate(() => { localStorage.setItem('eqAuditBig', '1'); });
  await page.goto(BASE + '/#/', { waitUntil: 'networkidle' });
  if (first && want('onb')) await check(page, `${P}-00-onb-grade`);
  await page.click(grade > 100 ? 'button.gradebtn.wide' : `button.gradebtn[aria-label="כיתה ${HE[grade]}"]`);
  if (grade >= 10) { await page.waitForSelector('button.track-card'); if (want('onb')) await check(page, `${P}-01-onb-track`); await page.locator('button.track-card', { hasText: LEVEL[grade] }).click(); }
  await sleep(250); if (want('onb')) await check(page, `${P}-02-onb-avatar`);
  await page.fill('input.name', 'נועה'); await page.click('button.avpick'); await page.waitForSelector('.mapv .hud', { timeout: 15000 });
  if (process.env.BIG === '1') await page.evaluate(async () => { const s = await import('./js/store.js'); s.S.settings.big = true; s.save(true); document.documentElement.classList.add('big'); });
  if (process.env.ZOOM === '1') await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await sleep(600);
  if (want('map')) { await check(page, `${P}-10-map`); if (SHOTS && vp === 'm390') await page.screenshot({ path: path.join(OUT, `${P}-11-map-full.png`), fullPage: true }); }
  if (want('stage')) { await page.goto(BASE + '/#/stage/0'); await page.waitForSelector('.stagev'); await check(page, `${P}-20-stage`); }
  const practice = await page.evaluate(async () => (await import('./js/games.js')).practiceFor(0));
  if (want('play')) for (const g of ['intro', practice[0], practice[1]]) {
    if (!g) continue;
    await page.goto(BASE + `/#/play/0/${g}`); await page.waitForSelector('.game', { timeout: 10000 }); await sleep(500);
    await check(page, `${P}-3${g === 'intro' ? 0 : practice.indexOf(g) + 1}-play-${g}`);
  }
  if (want('feedback')) {
    await page.goto(BASE + `/#/play/0/${practice.find(g => ['listen', 'pics', 'fill', 'match'].includes(g)) || practice[0]}`); await page.waitForSelector('.game'); await sleep(500);
    await page.evaluate(() => { const o = [...document.querySelectorAll('.opts .opt:not([disabled])')]; const b = o.find(x => !x._ok); if (b) { b.click(); return; }
      const t = [...document.querySelectorAll('button.tile:not([disabled])')]; const e = t.find(x => x.side === 'en'); const w = e && t.find(x => x.side === 'he' && x.w.n !== e.w.n); if (e && w) { e.click(); w.click(); } });
    await sleep(60); const shown = !!(await page.$('.mark.no')); await check(page, `${P}-34-feedback-wrong`, 0);   // ✕ must be on screen when the capture starts (the whole-page scan may outlast its 650 ms)
    if (!shown) errors.push(`${P} feedback-wrong: no ✕ visible at capture`);
  }
  if (want('result') && ['m390', 'd1280', 'm360'].includes(vp)) { await page.goto(BASE + '/#/play/0/intro'); await page.waitForSelector('.game'); if (!(await solve(page))) errors.push(`${P} result: solver did not finish`); await sleep(1600); if (!(await page.$('.rbox'))) errors.push(`${P} result screen missing`); await check(page, `${P}-40-result`); }
  for (const [r, n] of [['study', 50], ['ach', 60], ['shop', 70], ['me', 80]]) if (want(r)) { await page.goto(BASE + '/#/' + r); await sleep(400); await check(page, `${P}-${n}-${r}`); }
  if (want('parent') && first) {
    await page.goto(BASE + '/#/parent'); await sleep(300);
    const a = await page.locator('.gatebox .big').textContent().catch(() => null);
    if (a) { const [x, y] = a.match(/\d+/g).map(Number); await page.fill('.gatebox input', String(x * y)); await page.click('.gatebox .btn.primary'); await page.waitForSelector('.kpis'); await check(page, `${P}-90-parent`); }
  }
  await ctx.close();
}
if (require.main === module) (async () => {
  const browser = await launch();
  for (const vp of ONLYVP) { let first = true; for (const g of GR) { try { await run(browser, vp, g, first); } catch (e) { errors.push(`${vp}-g${g} FAIL ${e.message.split('\n')[0]}`); } first = false; process.stdout.write(`.${vp}/${g}`); } }
  await browser.close();
  const sum = {}; for (const f of findings) sum[f.k] = (sum[f.k] || 0) + 1;
  fs.writeFileSync(path.join(OUT, `audit${tag ? '-' + tag : ''}.json`), JSON.stringify({ screensChecked, summary: sum, errors, findings }, null, 1));
  console.log(`\nscreens ${screensChecked} findings ${JSON.stringify(sum)} errors ${errors.length}`); errors.slice(0, 20).forEach(e => console.log(e));
  process.exitCode = errors.length || findings.length ? 1 : 0;
})();
// self-test hook (tools/v4/audit_selftest.js): run the same layout+contrast checks on any page
module.exports = { probe: async (page, name) => { const n = findings.length; await check(page, name, 50); return findings.slice(n); } };
