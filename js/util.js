// Small DOM + misc helpers
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** h('div.cls#id', {attrs/on*}, ...children) */
export function h(tag, attrs, ...kids) {
  const m = tag.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m[1] || 'div');
  (m[2].match(/[.#][\w-]+/g) || []).forEach(t => t[0] === '.' ? el.classList.add(t.slice(1)) : (el.id = t.slice(1)));
  if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = k => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.append(k instanceof Node ? k : document.createTextNode(String(k))); };
  kids.forEach(add);
  return el;
}
export function put(el, ...kids) { el.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false)); return el; }
/** English text span (LTR, lang=en) */
export const en = (text, cls = '') => h('span.en' + (cls ? '.' + cls : ''), { lang: 'en', dir: 'ltr' }, text);
export function dayNum(d = new Date()) { return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }
export function fmtDay(n) { const d = new Date(n * 86400000); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`; }
export function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const sample = (a, k) => shuffle(a).slice(0, k);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
/** motion off: OS "reduce motion" OR the in-app "animations & effects" switch (html.calm) */
export const reduced = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVGNS = 'http://www.w3.org/2000/svg';
const DIR_ICONS = new Set(['back', 'fwd']);   // direction-dependent: mirrored in RTL by CSS (.ic.dir)
/** inline-sprite icon: svg.ic > use[href=#i-name]; decorative unless a label is given */
export function ic(name, label) {
  const s = document.createElementNS(SVGNS, 'svg'), u = document.createElementNS(SVGNS, 'use');
  s.setAttribute('class', 'ic ic-' + name + (DIR_ICONS.has(name) ? ' dir' : ''));
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('focusable', 'false');
  if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#i-' + name); s.append(u); return s;
}
const NUMRE = /([+\u2212-]?\d[\d,.]*\s*(?:\/|מתוך)\s*\d[\d,.]*(?:%|\s*XP)?|[+\u2212]\d[\d,.]*(?:\s*XP)?|\d[\d,.]*\s*XP|\d[\d,.]*\s*[–-]\s*\d[\d,.]*|\d[\d,.]*%)/g;
/** isolate fractions, "+N", "N XP", ranges and percents as LTR runs: "3 / 12" never renders as "12 / 3" in RTL */
export function num(text) {
  const out = []; let last = 0; text = String(text);
  for (const m of text.matchAll(NUMRE)) { if (m.index > last) out.push(text.slice(last, m.index)); out.push(h('bdi.num-ltr', { dir: 'ltr' }, m[0])); last = m.index + m[0].length; }
  if (last < text.length) out.push(text.slice(last));
  return out.length === 1 && typeof out[0] === 'string' ? out[0] : out;
}
const LATRE = /[A-Za-z][A-Za-z0-9'’.,:;&()\/+\-\u2013 ]*[A-Za-z0-9.)]|[A-Za-z]/g;
/** Hebrew text with embedded Latin runs ("(adjective)", "a book", "Academic (NAWL)") – each run isolated LTR */
export function heMixed(text) {
  text = String(text ?? ''); const out = []; let last = 0;
  for (const m of text.matchAll(LATRE)) { if (m.index > last) out.push(text.slice(last, m.index)); out.push(h('bdi', { dir: 'ltr', lang: 'en' }, m[0])); last = m.index + m[0].length; }
  if (!out.length) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export const nWords = n => n === 1 ? 'מילה אחת' : `${n} מילים`;
let toastT;
export function toast(msg, ms = 2200) {
  const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
let fbT;
/** one polite live region for answer feedback (games): "נכון" / "לא נכון – התשובה: X" */
export function announce(msg) {
  const f = $('#feedback'); if (!f) return;
  f.textContent = ''; clearTimeout(fbT); fbT = setTimeout(() => { f.textContent = msg; }, 30);
}
export function download(name, text, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const POS_HE = { n: 'שם עצם', v: 'פועל', adj: 'שם תואר', adv: 'תואר הפועל', prep: 'מילת יחס', pron: 'כינוי גוף', conj: 'מילת חיבור',
  det: 'מְיַדֵּעַ', exclam: 'מילת קריאה', 'aux v': 'פועל עזר', abbrev: 'קיצור' };
export const posTokens = pos => (pos || '').split(',').map(s => s.trim()).filter(Boolean);
export function posHe(pos) { const t = posTokens(pos); return t.length ? t.map(x => POS_HE[x] || x).join(' / ') : 'ביטוי'; }
export function posCat(pos) { const t = posTokens(pos)[0] || ''; return t === 'n' ? 'noun' : (t === 'v' || t === 'aux v') ? 'verb' : t === 'adj' ? 'adj' : 'other'; }
const heSenses = he => String(he).replace(/\([^)]*\)/g, ' ').replace(/[\u0591-\u05C7]/g, '').split(/[,/;]|\s+או\s+/).map(t => t.replace(/\.{2,}|…/g, '').trim()).filter(Boolean);
const enKey = en => String(en).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
/** true if two entries could be confused as the same answer */
export function overlaps(w, x) {
  if (w.n === x.n || enKey(w.en) === enKey(x.en) || w.he.trim() === x.he.trim()) return true;
  const a = new Set(heSenses(w.he)); return heSenses(x.he).some(t => a.has(t));
}
