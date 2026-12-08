// Mini-games. Each game gets a Session (scoring, combo, feedback) and resolves when finished.
import { h, put, en, shuffle, sample, sleep, clamp, toast, posHe, overlaps, reduced, ic, num, announce, heMixed } from './util.js';
import { S, answer, gainXp, gainCoins, comboMult, save } from './store.js';
import { playWord, playUrl, sfx, stop as stopAudio } from './audio.js';
import { D, W, distractors, stageSentences, scrambleWord, phraseTiles, themeOf, skinOf, tone, calmCopy, isEarly, TRACKS, PER_WORLD } from './data.js';

export const GAMES = {
  intro:   { icon: '📖', name: 'הכירו את המילים', short: 'כרטיסיות', desc: 'שמעו, ראו וזכרו – מילים חדשות ב־30 שניות' },
  match:   { icon: '⚡', name: 'התאמה מהירה', short: 'התאמה', desc: 'התאימו מילה לפירוש לפני שהזמן נגמר!' },
  pics:    { icon: '🖼️', name: 'שומעים ובוחרים', short: 'תמונות', desc: 'שמעו את המילה באנגלית ולחצו על התמונה' },
  listen:  { icon: '🎧', name: 'האזינו ובחרו', short: 'האזנה', desc: 'שמעו את המילה ובחרו את הפירוש' },
  scramble:{ icon: '🔤', name: 'בלגן אותיות', short: 'איות', desc: 'סדרו את האותיות ובנו את המילה' },
  fill:    { icon: '✍️', name: 'השלימו את המשפט', short: 'משפטים', desc: 'בחרו את המילה שחסרה במשפט' },
  memory:  { icon: '🃏', name: 'משחק זיכרון', short: 'זיכרון', desc: 'מצאו זוגות: מילה באנגלית + פירוש' },
  blitz:   { icon: '💥', name: 'בליץ', short: 'בליץ', desc: 'רפלקסים! 4 אפשרויות, שעון דופק, אל תפספסו' },
  boss:    { icon: '⚔️', name: 'קרב בוס', short: 'בוס', desc: 'נצחו את הבוס כדי לעבור שלב!' },
  review:  { icon: '🔁', name: 'חזרה יומית', short: 'חזרה', desc: 'המילים שהגיע זמנן לחזור' },
  forms:   { icon: '🧩', name: 'משפחות מילים', short: 'צורות', desc: 'בחרו את הצורה הנכונה מאותה משפחה – שם עצם, פועל, תואר' },
  reading: { icon: '📰', name: 'קטע קריאה', short: 'קריאה', desc: 'קטע קצר + שאלות הבנה בסגנון בגרות' },
  talk:    { icon: '💬', name: 'משפטים ושיחות', short: 'שיחה', desc: 'השלימו דיאלוג ובנו משפטים' },
  cards:   { icon: '📇', name: 'כרטיסיות', short: 'כרטיסיות', desc: 'הפכו כרטיס, דרגו את עצמכם – החזרה המרווחת מתעדכנת' },
  type:    { icon: '⌨️', name: 'בוחן הקלדה', short: 'הקלדה', desc: 'רואים בעברית, מקלידים באנגלית (סלחני לטעות קטנה)' },
};
export const theme = () => themeOf(S.profile?.grade || 7);
/** timers stretch for younger kids (still brisk) */
export const pace = () => theme() === 'kids' ? 1.5 : 1;
/** א׳–ב׳: listening-first, no reading – picture games only */
export const early = () => isEarly(S.profile?.grade || 7);
/** grades 1–3: no countdowns (review #1) */
/** grades 1–2: spoken Hebrew instructions for non-readers (review #1/#4) */
export const sayUi = clip => early() ? h('button.say-ui', { type: 'button', 'aria-label': 'הוראה – הקראה בקול', onclick: e => { e.stopPropagation(); sfx('tap'); playUrl(`audio/he/${clip}.mp3`); } }, ic('speaker'), h('span.say-ui-l', 'הוראה')) : null;
export const untimed = () => +(S.profile?.grade || 7) <= 3;
/** rounds of up to k words in which no two words could be confused (same/overlapping Hebrew gloss) */
export function safeRounds(ws, k) {
  const rounds = [];
  for (const w of ws) { const r = rounds.find(r => r.length < k && !r.some(x => overlaps(w, x))); r ? r.push(w) : rounds.push([w]); }
  // a tiny last round is merged into the previous one only while that stays ≤5 words (review #2 pacing);
  // otherwise it borrows words from the previous round so no round is a 1–2 word stub
  const last = rounds.at(-1), prev = rounds.at(-2);
  if (prev && last.length < 3 && !last.some(w => prev.some(x => overlaps(w, x)))) {
    if (prev.length + last.length <= 5) rounds.pop(), prev.push(...last);
    else while (last.length < 3 && prev.length > 3) last.push(prev.pop());
  }
  return rounds;
}
export const distinctWords = ws => ws.reduce((a, w) => (a.some(x => overlaps(w, x)) || a.push(w), a), []);
const young = () => +(S.profile?.grade || 7) <= 3;
const lettersTrack = () => !!TRACKS[D?.track]?.letters;
const hasSent = () => D && Object.keys(D.sent || {}).length > 0;
/** practice games offered in a stage, per age band */
/** review #3 #7: grade 3 is listening-first – spelling games open from chapter 2 */
export const spellingOpen = i => +(S.profile?.grade || 7) !== 3 || i >= PER_WORLD;
export function practiceFor(i) {
  const t = theme(), fill = hasSent() && stageSentences(i, 1).length ? ['fill'] : [];
  if (early()) return ['pics', 'memory'];
  if (t === 'kids') return [...(young() ? ['pics'] : []), 'match', 'listen', 'memory', ...(lettersTrack() || !spellingOpen(i) ? [] : ['scramble']), ...fill];
  if (t === 'bagrut') return [...fill, ...(formsPool(i).length >= 4 ? ['forms'] : []), 'match', 'listen', 'blitz', 'scramble'];
  return ['match', 'listen', 'scramble', ...fill, 'memory', 'blitz'];
}
export const missionPool = i => early() ? ['pics', 'memory'] : theme() === 'kids' ? ['match', 'listen', 'memory'] : theme() === 'bagrut' ? practiceFor(i).filter(g => ['fill', 'forms', 'blitz', 'match'].includes(g)) : ['match', 'blitz', 'listen', 'scramble'];
// review #5: grades 1–2 can't read yet – no XP numbers, turn counter or combo text in games (icons only)
const tiny = () => +(S.profile?.grade || 7) <= 2;
const labelTxt = w => w.en + (w.m ? ` (${w.m})` : '');
/** answer text: the word, and its disambiguating gloss as a separate small line (gloss-m) */
const label = w => w.m ? h('span.en', { lang: 'en', dir: 'ltr' }, w.en, h('small.gloss-m', ` (${w.m})`)) : en(w.en);
const optFace = o => typeof o.text === 'string' ? (o.lang === 'en' ? en(o.text) : heMixed(o.text)) : o.text;
const optName = o => o.label || (typeof o.text === 'string' ? o.text : o.text.textContent);
/** ✓ on the right answer, ✕ on a wrong pick (meaning never by colour alone) + one polite announcement */
function markOpts(grid, btn, ok, opts) {
  grid.querySelectorAll('button').forEach(b => { if (b._ok) { b.classList.add('right'); b.append(h('span.mark.ok', ic('check'))); } });
  if (!ok && btn) btn.append(h('span.mark.no', ic('x')));
  const right = opts.find(o => o.ok);
  announce(ok ? 'נכון' : `לא נכון – התשובה: ${right ? optName(right) : ''}`);
}

/** One play of one game: owns the top bar, combo, XP, and the result summary. */
export class Session {
  constructor(root, game, { onQuit, sub = '', title = null } = {}) {
    Object.assign(this, { game, ok: 0, bad: 0, xp: 0, coins: 0, combo: 0, maxCombo: 0, missed: new Set(), t0: Date.now(), dead: false, timers: new Set() });
    const g = GAMES[game];
    this.bar = h('div.gbar-fill');
    this.comboEl = h('div.combo', { 'aria-hidden': 'true' });   // the answer itself is announced via #feedback; no double announcement
    this.xpEl = tiny() ? h('div.gxp.kstars', { 'aria-hidden': 'true' }) : h('div.gxp', { dir: 'ltr' }, '0 XP');
    this.body = h('div.gbody');
    put(root, h('div.game.g-' + game,
      h('div.gtop',
        h('button.icon-btn.quit', { 'aria-label': 'יציאה מהמשחק', onclick: () => onQuit?.() }, ic('close')),
        h('h1.gtitle', h('span', { 'aria-hidden': 'true' }, game === 'boss' && ['bagrut', 'adult'].includes(skinOf(S.profile)) ? '📝' : g.icon), ' ', title || g.name, sub && h('small', ' · ' + sub)),
        this.xpEl),
      h('div.gbar', { 'aria-hidden': 'true' }, this.bar), this.comboEl, this.body));
    document.title = `${title || g.name} · English Quest`;
    const t = root.querySelector('.gtitle'); if (t) { t.tabIndex = -1; try { t.focus({ preventScroll: true }); } catch {} }
  }
  progress(f) { this.bar.style.width = clamp(f, 0, 1) * 100 + '%'; }
  later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms); this.timers.add(t); return t; }
  wait(ms) { return new Promise(r => this.later(r, ms)); }
  kill() { this.dead = true; this.timers.forEach(clearTimeout); this.timers.clear(); clearInterval(this.iv); stopAudio(); }
  /** record a correct answer (srs = false for games that test memory, not knowledge) */
  right(w, el, srs = true) {
    if (srs && w) answer(w.n, true);
    this.ok++; this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    S.stats.bestCombo = Math.max(S.stats.bestCombo, this.combo);
    const x = Math.round(10 * Math.min(comboMult(this.combo), this.comboCap || 4) * (this.xpScale || 1)); this.xp += x; this.coins += 1; gainXp(x); gainCoins(1);
    sfx(this.combo >= 3 ? 'combo' : 'ok', this.combo); this.float(tiny() ? '⭐' : '+' + x, el);
    if (untimed()) this.cheer(el);   // review #2: extra reward feedback for grades 1–3
    if (el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    if ([3, 6, 10, 15, 20].includes(this.combo) || (this.combo >= 25 && this.combo % 5 === 0)) {
      this.burst(tiny() ? '🔥🔥🔥' : this.combo >= 15 ? `🔥 ${this.combo} ברצף!` : (['bagrut', 'adult'].includes(skinOf(S.profile)) ? `רצף ${this.combo}` : `קומבו ×${comboMult(this.combo)}!`));
      this.juice(true);
    }
    this.showCombo();
  }
  wrong(w, el, srs = true) {
    if (srs && w) { answer(w.n, false); this.missed.add(w.n); }
    this.bad++; this.combo = 0; sfx('bad'); this.showCombo();
    if (el && !reduced()) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    this.juice(false);
    navigator.vibrate?.(60);
  }
  juice(good) {
    // screen shake: boss battles only, arcade skin only, effects on (PLAN §4.6)
    if (S.settings?.juice === false || reduced() || this.game !== 'boss' || skinOf(S.profile) !== 'arcade') return;
    const root = document.getElementById('app');
    if (!root) return;
    root.classList.remove('screen-shake'); void root.offsetWidth;
    if (!good) root.classList.add('screen-shake');
  }
  showCombo() {
    const m = comboMult(this.combo);
    if (tiny()) { this.xpEl.textContent = '⭐'.repeat(Math.min(this.ok, 5)); put(this.comboEl, this.combo >= 2 && h('span.chip' + (m > 1 ? '.hot.m' + m : ''), '🔥'.repeat(Math.min(this.combo, 5)))); return; }
    this.xpEl.textContent = this.xp + ' XP';
    put(this.comboEl, this.combo >= 2 && h('span.chip' + (m > 1 ? '.hot.m' + m : ''), `🔥 ${this.combo}`, m > 1 && h('b', ` ×${m}`)));
  }
  float(text, el) {
    const r = (el || this.body).getBoundingClientRect();
    if (reduced()) return;
    const f = h('div.floaty', { 'aria-hidden': 'true', dir: 'ltr', 'data-t': text });   // decorative (+XP is also in the HUD); text drawn by CSS so the fade-out is not read/scanned as text
    f.style.left = r.left + r.width / 2 + 'px'; f.style.top = r.top + 'px';
    document.body.append(f); setTimeout(() => f.remove(), 900);
  }
  cheer(el) {
    const r = (el || this.body).getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (!reduced()) for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + Math.random() * .6, d = 60 + Math.random() * 50;
      const p = h('div.spark', ['⭐', '🌟', '✨', '💫'][k % 4]); p.style.left = cx + 'px'; p.style.top = cy + 'px';
      p.style.setProperty('--dx', Math.cos(a) * d + 'px'); p.style.setProperty('--dy', Math.sin(a) * d + 'px');
      document.body.append(p); setTimeout(() => p.remove(), 800);
    }
    if (this.ok % 2 === 1 && ![3, 6, 10, 15, 20].includes(this.combo)) { const P = ['כל הכבוד!', 'מעולה!', 'יופי!', 'אלופים!', 'וואו!', 'נהדר!']; this.burst((tiny() ? '' : P[(this.ok >> 1) % P.length] + ' ') + ['🎉', '🌈', '🏆', '🥳'][(this.ok >> 1) % 4]); }
    sfx('sparkle');
  }
  burst(text) { const b = h('div.burst', { 'aria-hidden': 'true' }, text); this.body.append(b); setTimeout(() => b.remove(), 1000); }
  summary(extra = {}) {
    const total = this.ok + this.bad, acc = total ? this.ok / total : 1;
    return { game: this.game, ok: this.ok, bad: this.bad, acc, xp: this.xp, coins: this.coins, maxCombo: this.maxCombo, missed: [...this.missed], ms: Date.now() - this.t0, ...extra };
  }
}
const starsFor = acc => acc >= .9 ? 3 : acc >= .7 ? 2 : 1;
const wordHead = (w, big) => h('div.whead' + (big ? '.big' : ''), h('div.emoji', { 'aria-hidden': 'true' }, w.e || '✨'));
const counter = (k, n, pre = '') => h('div.count', tiny() ? `${pre ? pre + ' ' : 'כרטיס '}${k} מתוך ${n}` : [pre && pre + ' ', h('bdi.num-ltr', { dir: 'ltr' }, `${k} / ${n}`)]);

// ---------- generic multiple-choice question ----------
/** resolves true/false; opts = [{text, ok, lang}] */
function choice(sess, { prompt, opts, w, timer = 0, onTimeout, onRight, onWrong, wrongPause = 1300, cols, pic }) {
  if (untimed()) timer = 0;
  return new Promise(resolve => {
    let done = false, tbar;
    const grid = h('div.opts' + (cols ? '.c' + cols : '') + (pic ? '.pic' : ''));
    const finish = (ok, btn) => {
      if (done) return; done = true; clearInterval(sess.iv);
      grid.querySelectorAll('button').forEach(b => { b.disabled = true; }); markOpts(grid, btn, ok, opts);
      if (ok) { btn?.classList.add('pop'); sess.right(w, btn); onRight?.(); sess.later(() => resolve(true), 650); }
      else { btn?.classList.add('wrongc'); sess.wrong(w, btn || grid); onWrong?.(); sess.later(() => resolve(false), wrongPause); }
    };
    for (const o of opts) {
      const b = h('button.opt', { onclick: () => finish(o.ok, b), 'aria-label': o.label }, optFace(o));
      b._ok = o.ok; grid.append(b);
    }
    const kids = [prompt, grid];
    if (timer) {
      tbar = h('div.tfill'); kids.unshift(h('div.tbar', tbar));
      const t0 = Date.now(); let lastTick = 0;
      sess.iv = setInterval(() => {
        const left = 1 - (Date.now() - t0) / timer; tbar.style.width = Math.max(0, left) * 100 + '%';
        tbar.classList.toggle('low', left < .35);
        const s = Math.ceil(left * timer / 1000); if (left < .35 && s !== lastTick) { lastTick = s; sfx('tick'); }
        if (left <= 0) { onTimeout?.(); toast('⏰ נגמר הזמן!', 1000); finish(false, null); }
      }, 100);
    }
    put(sess.body, h('div.q', kids));
  });
}
const heOpts = (w, prefer) => shuffle([{ text: w.he, ok: true }, ...distractors(w, 3, 'he', prefer).map(x => ({ text: x.he }))]);
const enOpts = (w, prefer) => shuffle([{ text: label(w), label: labelTxt(w), ok: true, lang: 'en' }, ...distractors(w, 3, 'en', prefer).map(x => ({ text: label(x), label: labelTxt(x), lang: 'en' }))]);
const audioBtn = (w, lang = 'en', big) => { const b = h('button.say' + (big ? '.big' : '') + (lang === 'he' ? '.he' : ''), { 'aria-label': lang === 'en' ? 'השמיעו באנגלית' : 'השמיעו בעברית', onclick: e => { e.stopPropagation(); playWord(w, lang, b); } }, ic('speaker')); return b; };

// 🖼️ picture / letter answer (no reading needed)
const picFace = w => lettersTrack() ? h('span.picletter', { lang: 'en', dir: 'ltr' }, w.en) : h('span.picemoji', { 'aria-hidden': 'true' }, w.e || '✨');
function picOpts(w, pool) {
  const out = [w], key = x => lettersTrack() ? x.en : x.e;
  for (const x of [...shuffle(pool), ...shuffle(D.words)]) { if (out.length >= 4) break; if (x.e && !out.some(y => key(y) === key(x) || y.n === x.n)) out.push(x); }
  return shuffle(out.map(x => ({ text: picFace(x), ok: x === w, label: x.en })));
}
function qPic(sess, w, pool, timer = 0) {
  const prompt = h('div.prompt', h('div.qhint', lettersTrack() ? 'הקשיבו ולחצו על האות' : 'הקשיבו ולחצו על התמונה', sayUi(lettersTrack() ? 11130 : 11102)), audioBtn(w, 'en', true));
  sess.later(() => playWord(w, 'en'), 150);
  return choice(sess, { prompt, w, timer, cols: 2, pic: true, opts: picOpts(w, pool), onRight: () => sess.later(() => playWord(w, 'he'), 250), onWrong: () => playWord(w, 'en'), wrongPause: 1800 });
}
export async function pics(sess, words, n = 8) {
  const q = shuffle(words).slice(0, n); let first = 0, asked = 0; const retried = new Set();
  for (let k = 0; k < q.length; k++) {
    if (sess.dead) return;
    sess.progress(k / q.length);
    const ok = await qPic(sess, q[k], words);
    if (k < n) { asked++; if (ok) first++; }
    if (!ok && !retried.has(q[k].n)) { retried.add(q[k].n); q.push(q[k]); }
  }
  sess.progress(1);
  const acc = first / Math.max(1, asked);
  return sess.summary({ acc, stars: starsFor(acc) });
}

// question builders used by listen / boss / review
function qListen(sess, w, pool, timer) {
  const asEn = Math.random() < .3;  // sometimes pick the written word instead of the meaning
  const prompt = h('div.prompt', h('div.qhint', asEn ? 'מה שמעתם? בחרו את המילה' : 'מה פירוש המילה ששמעתם?'), audioBtn(w, 'en', true));
  sess.later(() => playWord(w, 'en'), 120);
  return choice(sess, { prompt, w, timer, opts: asEn ? enOpts(w, pool) : heOpts(w, pool), onWrong: () => playWord(w, 'en'), wrongPause: 1600 });
}
function qEnHe(sess, w, pool, timer) {
  const prompt = h('div.prompt', h('div.qhint', 'מה הפירוש?'), wordHead(w), h('div.word', en(w.en), w.m && h('small', en(` (${w.m})`)), audioBtn(w)));
  return choice(sess, { prompt, w, timer, opts: heOpts(w, pool), onRight: () => playWord(w, 'en') });
}
function qHeEn(sess, w, pool, timer) {
  const prompt = h('div.prompt', h('div.qhint', 'איך אומרים באנגלית?'), wordHead(w), h('div.word.he', w.he));
  return choice(sess, { prompt, w, timer, opts: enOpts(w, pool), onRight: () => playWord(w, 'en') });
}
function qSentence(sess, s, timer) {
  const w = W(s.n); const [a, b] = s.s.split('___');
  const blank = h('span.blank', '?');
  const prompt = h('div.prompt', h('div.qhint', 'איזו מילה חסרה?'), h('p.sentence', { lang: 'en', dir: 'ltr' }, a, blank, b));
  const opts = shuffle([{ text: s.a, ok: true, lang: 'en' }, ...s.o.map(t => ({ text: t, lang: 'en' }))]);
  const reveal = ok => { blank.textContent = s.a; blank.classList.add(ok ? 'ok' : 'no'); prompt.append(h('div.gloss', w.e + ' ', en(w.en), ' = ', w.he)); playWord(w, 'en'); };
  return choice(sess, { prompt, w, timer, opts, cols: 2, onRight: () => reveal(true), onWrong: () => reveal(false), wrongPause: 2200 });
}

// ---------- 📖 intro cards ----------
export async function intro(sess, words) {
  let i = 0;
  await new Promise(resolve => {
    const show = () => {
      if (sess.dead) return;
      const w = words[i]; sess.progress((i + 1) / words.length);
      const card = h('div.card.flipin',
        h('div.emoji.huge', { 'aria-hidden': 'true' }, w.e || '✨'),
        h('div.word.big', en(w.en), audioBtn(w)),
        w.m && h('div.mhint', en(`(${w.m})`)),
        h('div.pos', posHe(w.pos)),
        h('div.he.big', heMixed(w.he), audioBtn(w, 'he')),
        counter(i + 1, words.length));
      const nav = h('div.row.navbtns',
        h('button.btn.ghost', { disabled: i === 0, onclick: () => { i--; sfx('whoosh'); show(); } }, ic('back'), ' הקודם'),
        h('button.btn.ghost.small', { onclick: () => { sfx('whoosh'); resolve(); } }, 'דלגו ', ic('fwd')),
        h('button.btn.primary', { onclick: () => { if (++i >= words.length) resolve(); else { sfx('whoosh'); show(); } } }, i === words.length - 1 ? (['bagrut', 'adult'].includes(skinOf(S.profile)) ? 'לתרגול' : 'יאללה! 🎮') : ['הבא ', ic('fwd')]));
      put(sess.body, h('div.intro', card, nav));
      swipe(card, dir => { if (dir === 'next') nav.lastChild.click(); else if (i > 0) nav.firstChild.click(); });
      sess.later(async () => { await playWord(w, 'en'); if (!sess.dead && words[i] === w) { await sleep(120); if (words[i] === w && !sess.dead) playWord(w, 'he'); } }, 80);
    };
    show();
  });
  stopAudio();
  for (const w of words) { const r = (S.tracks[S.profile.track].words[w.n] ||= { b: 0, due: 0, ok: 0, bad: 0, seen: 0 }); r.seen ||= Date.now(); }
  sess.xp += 20; gainXp(20); save();
  return sess.summary({ stars: 3, acc: 1, words: words.length });
}
function swipe(el, cb) {
  let x0 = null;
  el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) cb(dx > 0 ? 'next' : 'prev'); });  // RTL: swipe right = next
}

// ---------- ⚡ speed match ----------
export async function match(sess, words) {
  const ws = shuffle(words), rounds = safeRounds(ws, 4), free = untimed();
  sess.xpScale = .5; sess.comboCap = 2;   // review #3 #5: 12 easy pairs per round – per-answer XP in line with the other games
  let timeLeft = Math.round(60 * pace()), matched = 0; const total = ws.length;
  const clock = h('div.clock', { role: 'timer', 'aria-label': 'זמן שנותר', dir: 'ltr' }, free ? '🐢' : String(timeLeft));
  let over = false;
  await new Promise(resolve => {
    const tick = () => {
      timeLeft = Math.max(0, timeLeft - .1); clock.textContent = Math.ceil(timeLeft); clock.classList.toggle('low', timeLeft < 10);
      if (timeLeft < 10 && Math.abs(timeLeft - Math.round(timeLeft)) < .05) sfx('tick');
      if (timeLeft <= 0) { over = true; clearInterval(sess.iv); resolve(); }
    };
    if (!free) sess.iv = setInterval(tick, 100);
    const play = r => {
      if (sess.dead) return;
      if (r >= rounds.length) { clearInterval(sess.iv); return resolve(); }
      const set = rounds[r]; let sel = null, left = set.length;
      const L = h('div.col.encol'), R = h('div.col.hecol');
      const pick = b => {
        if (b.disabled || over) return; sfx('tap');
        if (!sel || sel.side === b.side) { sel?.classList.remove('sel'); sel = b; b.classList.add('sel'); return; }
        const a = sel; sel = null; a.classList.remove('sel');
        const eb = a.side === 'en' ? a : b, hb = a.side === 'he' ? a : b;
        if (eb.w.n === hb.w.n) {
          eb.disabled = hb.disabled = true; eb.classList.add('done'); hb.classList.add('done'); for (const t of [eb, hb]) t.append(h('span.mark.ok', ic('check')));
          sess.right(eb.w, hb); timeLeft += 2; matched++; sess.progress(matched / total); playWord(eb.w, 'en');
          if (--left === 0) sess.later(() => play(r + 1), 350);
          announce(`נכון: ${eb.w.en} = ${eb.w.he}`);
        } else {
          sess.wrong(eb.w, eb); timeLeft = Math.max(0, timeLeft - 3);
          // ✕ + error border held ≥600ms on both picks (no animation needed to see it)
          for (const t of [eb, hb]) { t.classList.add('miss'); const m = h('span.mark.no', ic('x')); t.append(m); setTimeout(() => { t.classList.remove('miss'); m.remove(); }, 650); }
          if (!reduced()) { hb.classList.add('shake'); setTimeout(() => hb.classList.remove('shake'), 400); }
          announce('לא נכון – נסו זוג אחר');
        }
      };
      // one 2-column grid (grid-auto-rows:1fr) → every row the same height; Hebrew column first in DOM (right side in RTL)
      shuffle(set).forEach((w, k) => { const b = h('button.tile', { style: { gridRow: k + 1, gridColumn: 2 }, onclick: () => pick(b) }, label(w)); b.w = w; b.side = 'en'; L.append(b); });
      shuffle(set).forEach((w, k) => { const b = h('button.tile.he', { style: { gridRow: k + 1, gridColumn: 1 }, onclick: () => pick(b) }, heMixed(w.he)); b.w = w; b.side = 'he'; R.append(b); });
      put(sess.body, h('div.matchwrap', h('div.mhead', h('span.qhint', 'לחצו על מילה ועל הפירוש שלה'), clock), h('div.cols', R, L), counter(r + 1, rounds.length, 'סיבוב')));
    };
    play(0);
  });
  const bonus = matched === total && !free ? Math.min(30, Math.round(timeLeft)) : 0;   // review #3 #5: capped so match does not out-earn other games
  if (bonus) { sess.xp += bonus; gainXp(bonus); }
  const acc = (matched / total) * (sess.ok / Math.max(1, sess.ok + sess.bad));
  return sess.summary({ acc, stars: matched < total ? 1 : starsFor(acc), timeLeft: Math.round(timeLeft), bonus, note: free ? '🐢 בלי שעון – בקצב שלכם' : matched < total ? `⏰ הזמן נגמר – התאמתם ${matched} מתוך ${total}` : `⏱️ נשארו ${Math.round(timeLeft)} שניות · בונוס +${bonus} XP`, speedy: matched === total && timeLeft >= 20 });
}

// ---------- 🎧 listen & pick ----------
export async function listen(sess, words, n = 10) {
  const q = shuffle(words).slice(0, n); let first = 0, asked = 0; const retried = new Set();
  for (let k = 0; k < q.length; k++) {
    if (sess.dead) return;
    sess.progress(k / q.length);
    const ok = await qListen(sess, q[k], words);
    if (k < n) { asked++; if (ok) first++; }
    if (!ok && !retried.has(q[k].n)) { retried.add(q[k].n); q.push(q[k]); }
  }
  sess.progress(1);
  const acc = first / asked;
  return sess.summary({ acc, stars: starsFor(acc), ears: first === n });
}

// ---------- 🔤 letter scramble ----------
export async function scramble(sess, words) {
  const items = shuffle(words).map(w => ({ w, word: scrambleWord(w), tiles: phraseTiles(w) })).filter(x => x.word || x.tiles).slice(0, 6);
  let firstTry = 0;
  for (let k = 0; k < items.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / items.length);
    const ok = await spellOne(sess, items[k]);
    if (ok) firstTry++;
  }
  sess.progress(1);
  const acc = items.length ? firstTry / items.length : 1;
  return sess.summary({ acc, stars: starsFor(acc) });
}
function spellOne(sess, { w, word, tiles }) {
  const pieces = word ? [...word] : tiles.map(t => t);
  const target = pieces.join(word ? '' : ' ');
  let order = shuffle(pieces.map((p, i) => i));
  for (let t = 0; t < 5 && order.every((x, i) => x === i); t++) order = shuffle(order);
  return new Promise(resolve => {
    let tries = 0; const filled = []; // indexes into pieces
    const slots = h('div.slots' + (word ? '' : '.words'), { dir: 'ltr', style: { '--n': pieces.length } });
    const bank = h('div.bank', { dir: 'ltr' });
    const hintBtn = h('button.btn.small.hint', { onclick: () => hint() }, `💡 רמז (${S.powers.hint})`);   // label updated in render()
    const render = () => {
      put(slots, pieces.map((_, i) => h('button.slot' + (filled[i] != null ? '.full' : ''), { 'aria-label': filled[i] != null ? `${pieces[filled[i]]} – הסרה` : `משבצת ${i + 1} ריקה`, onclick: () => { if (filled[i] != null && !lock) { filled.splice(i, 1); sfx('tap'); render(); } } }, filled[i] != null ? pieces[filled[i]] : '')));
      put(bank, order.map(i => h('button.ltr' + (word ? '' : '.wtile'), { disabled: filled.includes(i), onclick: () => { if (lock || filled.includes(i) || filled.length >= pieces.length) return; filled.push(i); sfx('tap'); render(); if (filled.length === pieces.length) check(); } }, pieces[i])));
      hintBtn.textContent = `💡 רמז (${S.powers.hint})`;
    };
    let lock = false;
    const check = () => {
      const got = filled.map(i => pieces[i]).join(word ? '' : ' ');
      if (got === target) {
        lock = true; slots.classList.add('solved'); slots.append(h('span.mark.ok', ic('check'))); announce(`נכון: ${target}`);
        if (tries === 0) sess.right(w, slots); else { sess.combo = 0; sess.showCombo(); sfx('ok'); }
        playWord(w, 'en'); sess.later(() => resolve(tries === 0), 900);
      } else {
        tries++;
        if (tries === 1) { lock = true; sess.wrong(w, slots); slots.classList.add('miss'); const m = h('span.mark.no', ic('x')); slots.append(m); announce('לא בדיוק – נסו שוב'); toast('כמעט! נסו שוב 💪', 1100); sess.later(() => { slots.classList.remove('miss'); filled.length = 0; lock = false; render(); }, 600); }   // lock: taps during the reset could trigger a 2nd check; ✕ held 600ms
        else { lock = true; sess.wrong(null, slots); filled.length = 0; pieces.forEach((_, i) => filled.push(i)); render(); slots.classList.add('revealed', 'miss'); slots.append(h('span.mark.no', ic('x'))); announce(`התשובה: ${target}`); playWord(w, 'en'); sess.later(() => resolve(false), 1800); }
      }
    };
    const hint = () => {
      if (lock) return;
      if (S.powers.hint <= 0) return toast('אין רמזים 😅 אפשר לקנות בחנות 🛒');
      // keep the correct prefix, then add the next correct piece
      let k = 0; while (k < filled.length && pieces[filled[k]] === pieces[k]) k++;
      filled.length = k;
      const idx = order.find(i => !filled.includes(i) && pieces[i] === pieces[k]);
      if (idx == null) return;
      S.powers.hint--; save(); filled.push(idx); sfx('coin'); render(); tries = Math.max(tries, 1);
      if (filled.length === pieces.length) check();
    };
    render();
    put(sess.body, h('div.spell', { 'data-n': w.n },
      h('div.qhint', word ? 'סדרו את האותיות למילה באנגלית' : 'סדרו את המילים לביטוי באנגלית'),
      wordHead(w, true), h('div.he.big', heMixed(w.he), w.m && h('small', en(` (${w.m})`))),
      slots, bank,
      h('div.row', hintBtn, h('button.btn.small.ghost', { onclick: () => { if (!lock) { filled.pop(); sfx('tap'); render(); } } }, '⌫ מחיקה'), audioBtn(w))));
  });
}

// ---------- ✍️ fill in the blank ----------
export async function fill(sess, stageIdx, list) {
  const items = list || stageSentences(stageIdx, 6); let first = 0;
  if (!items.length) return sess.summary({ acc: 1, stars: 3, note: 'אין משפטים לשלב הזה עדיין' });
  for (let k = 0; k < items.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / items.length);
    if (await qSentence(sess, items[k])) first++;
  }
  sess.progress(1);
  const acc = first / items.length;
  return sess.summary({ acc, stars: starsFor(acc) });
}

// ---------- 🃏 memory ----------
export async function memory(sess, words) {
  const ws = sample(distinctWords(shuffle(words.filter(w => w.he.length <= 22 && w.en.length <= 18))), 6);
  const cards = shuffle(ws.flatMap(w => [{ w, side: 'en' }, { w, side: 'he' }]));
  let open = [], moves = 0, pairs = 0, busy = false;
  const movesEl = h('span', '0');
  await new Promise(resolve => {
    const grid = h('div.mgrid');
    for (const c of cards) {
      const face = early() ? h('div.face.picface', picFace(c.w)) : c.side === 'en' ? h('div.face', h('span.memo-emoji', c.w.e || ''), en(c.w.en)) : h('div.face.he', c.w.he);
      const b = h('button.mcard', { 'aria-label': 'קלף סגור', onclick: () => flip(b) }, h('div.inner', h('div.back', { 'aria-hidden': 'true' }, '✦'), face));
      b.c = c; grid.append(b);
    }
    const flip = b => {
      if (busy || b.classList.contains('open') || sess.dead) return;
      b.classList.add('open'); sfx('flip'); open.push(b); b.setAttribute('aria-label', 'קלף: ' + (b.c.side === 'en' || early() ? b.c.w.en : b.c.w.he));
      if (b.c.side === 'en' || early()) playWord(b.c.w, 'en');
      if (open.length < 2) return;
      moves++; movesEl.textContent = moves;
      const [a, c] = open; open = [];
      if (a.c.w.n === c.c.w.n) {
        a.classList.add('matched'); c.classList.add('matched'); a.append(h('span.mark.ok', ic('check'))); c.append(h('span.mark.ok', ic('check'))); announce(`זוג: ${a.c.w.en} = ${a.c.w.he}`); sess.right(a.c.w, c, false); pairs++; sess.progress(pairs / ws.length);
        if (pairs === ws.length) sess.later(resolve, 700);
      } else {
        busy = true; sess.combo = 0; sess.showCombo(); announce('לא זוג');
        const ms = [a, c].map(x => { x.classList.add('miss'); const m = h('span.mark.no', ic('x')); x.append(m); return m; });
        sess.later(() => { for (const x of [a, c]) { x.classList.remove('open', 'miss'); x.setAttribute('aria-label', 'קלף סגור'); } ms.forEach(m => m.remove()); busy = false; }, 850);
      }
    };
    put(sess.body, h('div.memory', h('div.mhead', h('span.qhint', 'מצאו את הזוגות', sayUi(11103)), !tiny() && h('span.moves', 'תורות: ', movesEl)), grid));
  });
  const acc = clamp(1 - (moves - ws.length) / (ws.length * 2), 0, 1);
  return sess.summary({ acc, ok: ws.length, bad: 0, stars: moves <= 9 ? 3 : moves <= 13 ? 2 : 1, note: `🃏 ${moves} תורות (הכי טוב אפשרי: 6)`, memory: moves <= 10 });
}

// ---------- ⚔️ boss battle / 🔁 review (mixed question types) ----------
export async function boss(sess, words, { world, hearts = 3, stageIdx, review = false }) {   // world = chapterMeta(...) (skin-aware names)
  const hp0 = review ? words.length : Math.min(10, words.length); let hp = hp0, lives = hearts; const maxLives = hearts;
  const queue = shuffle(words).slice(0, hp0); const pool = words;
  const sents = new Map();
  for (const w of words) { const l = D.sent[w.n] || []; if (l.length) sents.set(w.n, { ...l[Math.floor(Math.random() * l.length)], n: w.n }); }
  const hpFill = h('div.hpfill'); const heartsEl = h('div.hearts', { role: 'img' }); const bossEl = h('div.boss-emoji', { 'aria-hidden': 'true' }, review ? '🦉' : world.boss);
  const drawHearts = () => { heartsEl.setAttribute('aria-label', `חיים: ${lives} מתוך ${maxLives}`); put(heartsEl, Array.from({ length: maxLives }, (_, i) => h('span' + (i < lives ? '' : '.lost'), { 'aria-hidden': 'true' }, i < lives ? '❤️' : '🖤'))); };
  const arena = h('div.arena', h('div.bossbox', bossEl, h('div.bossname', review ? 'ינשוף החזרה' : skinOf(S.profile) === 'adult' ? `אתגר הפרק · ${world.bossName}` : world.bossName), h('div.hp', hpFill)), !review && heartsEl);
  const area = h('div.qarea');
  put(sess.body, h('div.battle', arena, area)); drawHearts();
  if (!review) { sfx('boss'); sess.burst(tone('bossStart', skinOf(S.profile), { n: world.n, name: world.bossName })); }
  // questions render into `area` instead of the whole body
  const realBody = sess.body; sess.body = area;
  const types = early() ? ['pic'] : theme() === 'kids' ? ['enhe', 'listen', 'enhe', 'fill'] : ['enhe', 'listen', 'fill', 'heen'];
  let k = 0, lostAny = false;
  while (hp > 0 && (review || lives > 0) && queue.length) {
    if (sess.dead) return sess.summary({ won: false, stars: 0 });
    const w = queue.shift(); const t = types[k++ % types.length];
    const timer = review ? 0 : Math.max(7000, 10000 - k * 200) * pace();
    let ok;
    if (t === 'pic') ok = await qPic(sess, w, pool, 0);
    else if (t === 'fill' && sents.has(w.n)) ok = await qSentence(sess, sents.get(w.n), timer);
    else if (t === 'listen' || (t === 'fill' && k % 2)) ok = await qListen(sess, w, pool, timer);
    else if (t === 'heen') ok = await qHeEn(sess, w, pool, timer);
    else ok = await qEnHe(sess, w, pool, timer);
    if (sess.dead) return sess.summary({ won: false, stars: 0 });
    if (ok) { hp--; sfx('hit'); bossEl.classList.remove('hit'); void bossEl.offsetWidth; bossEl.classList.add('hit'); }
    else { if (!review) { lives--; lostAny = true; drawHearts(); sfx('hurt'); realBody.classList.remove('hurt'); void realBody.offsetWidth; realBody.classList.add('hurt'); } queue.push(w); }
    hpFill.style.width = (hp / hp0) * 100 + '%'; sess.progress(1 - hp / hp0);
    if (!queue.length && hp > 0) queue.push(...shuffle(words).slice(0, hp));
  }
  sess.body = realBody;
  const won = hp <= 0;
  if (won) { bossEl.classList.add('defeated'); await sess.wait(700); }
  const stars = !won ? 0 : !lostAny ? 3 : lives >= 2 ? 2 : 1;
  return sess.summary({ won, stars, perfect: won && !lostAny, acc: sess.ok / Math.max(1, sess.ok + sess.bad) });
}

// ---------- 💥 Blitz – high-energy timed reflexes ----------
export async function blitz(sess, words, { target = 14 } = {}) {
  const pool = shuffle(words);
  let lives = 3, score = 0, i = 0, streakOk = 0;
  const ghost = S.rival?.bestBlitz || 35;
  const livesEl = h('span.lives', { role: 'img', 'aria-label': 'חיים: 3' }, '❤️❤️❤️');
  const scoreEl = h('span.score', '0');
  const ghostEl = h('span.ghost', ['bagrut', 'adult'].includes(skinOf(S.profile)) ? `🏅 שיא: ${ghost}` : `👻 ${ghost}`);
  const timerFill = h('div');
  const wordEl = h('div.blitz-word');
  const wrap = h('div.blitz',
    h('div.blitz-hud', livesEl, scoreEl, ghostEl),
    h('div.blitz-timer', timerFill),
    wordEl);
  put(sess.body, wrap);
  sfx('blitz');

  const drawLives = () => { livesEl.textContent = '❤️'.repeat(lives) + '🖤'.repeat(3 - lives); livesEl.setAttribute('aria-label', `חיים: ${lives}`); };
  drawLives();

  while (lives > 0 && i < target && !sess.dead) {
    const w = pool[i % pool.length]; i++;
    sess.progress(i / target);
    const limit = Math.max(1400, 2800 - i * 80) * pace();
    const asHe = Math.random() < 0.55;
    put(wordEl, asHe
      ? h('div', h('div.qhint', 'איך אומרים באנגלית?'), h('div.he.big', w.he))
      : h('div', h('div.qhint', 'מה הפירוש?'), h('div.word', label(w), audioBtn(w))));
    if (!asHe) sess.later(() => playWord(w, 'en'), 40);
    else sfx('blitz');

    const ok = await new Promise(resolve => {
      let done = false;
      const opts = asHe ? enOpts(w, words) : heOpts(w, words);
      const grid = h('div.opts');
      const finish = (good, btn) => {
        if (done) return; done = true; clearInterval(sess.iv);
        grid.querySelectorAll('button').forEach(b => { b.disabled = true; }); markOpts(grid, btn, good, opts);
        if (good) { btn?.classList.add('pop'); sess.right(w, btn); score += 5 + Math.min(10, sess.combo); scoreEl.textContent = score; streakOk++; resolve(true); }
        else { btn?.classList.add('wrongc'); sess.wrong(w, btn || grid); resolve(false); }
      };
      for (const o of opts) {
        const b = h('button.opt', { onclick: () => finish(!!o.ok, b), 'aria-label': o.label }, optFace(o));
        b._ok = o.ok; grid.append(b);
      }
      const old = wrap.querySelector('.opts'); if (old) old.remove();
      wrap.append(grid);
      const t0 = Date.now();
      sess.iv = setInterval(() => {
        const left = 1 - (Date.now() - t0) / limit;
        timerFill.style.transform = `scaleX(${Math.max(0, left)})`;
        if (left < 0.3) sfx('tick');
        if (left <= 0) { toast('⏰', 600); finish(false, null); }
      }, 50);
    });

    if (!ok) { lives--; drawLives(); sfx('hurt'); if (lives <= 0) { await sess.wait(600); break; } }
    await sess.wait(ok ? 280 : 600);   // ✕/✓ visible ≥600ms after a miss
  }

  sess.progress(1);
  const acc = sess.ok / Math.max(1, sess.ok + sess.bad);
  return sess.summary({
    acc, stars: score >= 60 ? 3 : score >= 35 ? 2 : score >= 15 ? 1 : 0,
    score, note: `💥 ניקוד בליץ: ${score}` + (score > ghost ? (calmCopy('ניצחתם את הצל!', skinOf(S.profile)) === 'ניצחתם את הצל!' ? ' · ניצחתם את הצל! 👻' : ' · שיא אישי חדש!') : ['bagrut', 'adult'].includes(skinOf(S.profile)) ? ` · השיא שלך: ${ghost}` : ` · צל: ${ghost}`),
    blitzScore: score, beatGhost: score > ghost,
  });
}

// ---------- 🧩 word families (Band III "selected family members" column) ----------
const POS_FULL = { n: 'שם עצם (noun)', v: 'פועל (verb)', adj: 'שם תואר (adjective)', adv: 'תואר הפועל (adverb)', prep: 'מילת יחס (preposition)', conj: 'מילת חיבור (conjunction)' };
/** official family members split into single-word {w, form, pos} items */
export function familyItems(words) {
  const out = [];
  for (const w of words) {
    if (!w.f || !w.fp) continue;
    const fs = w.f.split(/\s+/), ps = w.fp.split(/\s+/);
    if (fs.length !== ps.length) continue;
    fs.forEach((form, k) => { if (/^[a-z-]+$/i.test(form) && form.toLowerCase() !== w.en.toLowerCase() && POS_FULL[ps[k]]) out.push({ w, form, pos: ps[k] }); });
  }
  return out;
}
let famAll = null, famTrack = null;
function allFamilies() { if (famTrack !== D.track) { famAll = familyItems(D.words); famTrack = D.track; } return famAll; }
export function formsPool(i) {
  const all = allFamilies(); if (!all.length) return [];
  const near = new Set(D.stages.slice(Math.max(0, i - 3), i + 2).flat());
  const here = new Set(D.stages[i] || []);
  const a = all.filter(x => here.has(x.w.n)), b = all.filter(x => near.has(x.w.n) && !here.has(x.w.n));
  let pool = [...shuffle(a), ...shuffle(b)];
  if (pool.length < 6) pool = [...pool, ...shuffle(all.filter(x => !near.has(x.w.n)))];
  return pool.slice(0, 6);
}
const suffix = s => s.slice(-3);
function qForm(sess, it, timer) {
  const all = allFamilies(); const same = all.filter(x => x.pos === it.pos && x.form !== it.form && x.w.n !== it.w.n);
  const close = shuffle(same.filter(x => suffix(x.form) === suffix(it.form)));
  const picks = [...new Set([...close, ...shuffle(same)].map(x => x.form))].slice(0, 3);
  const prompt = h('div.prompt', h('div.qhint', 'איזו מילה שייכת למשפחה של'), h('div.word', en(it.w.en), audioBtn(it.w)), h('div.he', it.w.he),
    h('div.qhint', 'בתור ', h('b', POS_FULL[it.pos]), '?'));
  const opts = shuffle([{ text: it.form, ok: true, lang: 'en' }, ...picks.map(t => ({ text: t, lang: 'en' }))]);
  return choice(sess, { prompt, w: it.w, timer, opts, cols: 2, wrongPause: 1800, onRight: () => playWord(it.w, 'en') });
}
export async function forms(sess, items) {
  if (!items.length) return sess.summary({ acc: 1, stars: 3, note: 'אין משפחות מילים ברשימה הזו' });
  let first = 0;
  for (let k = 0; k < items.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / items.length);
    if (await qForm(sess, items[k], 0)) first++;
  }
  sess.progress(1); const acc = first / items.length;
  return sess.summary({ acc, stars: starsFor(acc), note: 'המשפחות לקוחות מעמודת "selected family members" ברשימה הרשמית' });
}

// ---------- 📰 reading snippet (written for the app – not an official exam text) ----------
export async function reading(sess, r) {
  let first = 0; const text = h('div.passage', { lang: 'en', dir: 'ltr' }, h('h3', r.title), h('p', r.text));
  for (let k = 0; k < r.q.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / r.q.length);
    const q = r.q[k];
    const prompt = h('div.prompt', text, h('div.qhint', `שאלה ${k + 1} מתוך ${r.q.length}`), h('p.rq', { lang: 'en', dir: 'ltr' }, q.q));
    if (await choice(sess, { prompt, w: null, opts: shuffle([{ text: q.a, ok: true, lang: 'en' }, ...q.o.map(t => ({ text: t, lang: 'en' }))]), wrongPause: 2200 })) first++;
  }
  sess.progress(1); const acc = first / r.q.length;
  return sess.summary({ acc, stars: starsFor(acc), note: 'קטע הקריאה נכתב במיוחד לאפליקציה (אינו קטע בחינה רשמי)' });
}

// ---------- 💬 conversation sentences (from band2-study) ----------
export async function talk(sess, items) {
  let first = 0;
  for (let k = 0; k < items.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / items.length);
    const it = items[k], w = W(it.t?.[0]);
    let ok;
    if (it.type === 'build') ok = await buildOne(sess, it, w);
    else {
      const body = it.type === 'dialog'
        ? h('div.dialog', { lang: 'en', dir: 'ltr' }, it.lines.map((l, j) => h('div.bubble2' + (j % 2 ? '.b' : '.a'), h('span.who', j % 2 ? '🤖' : '🦊'), l.en)))
        : h('p.sentence', { lang: 'en', dir: 'ltr' }, it.s);
      const prompt = h('div.prompt', h('div.qhint', it.type === 'dialog' ? 'השלימו את השיחה' : 'איזו מילה חסרה?'), body);
      ok = await choice(sess, { prompt, w, cols: 2, wrongPause: 2200, opts: shuffle(it.opts.map(t => ({ text: t, ok: it.ans.includes(t), lang: 'en' }))),
        onRight: () => prompt.append(h('div.gloss', it.he)), onWrong: () => prompt.append(h('div.gloss', it.he)) });
    }
    if (ok) first++;
  }
  sess.progress(1); const acc = items.length ? first / items.length : 1;
  return sess.summary({ acc, stars: starsFor(acc), note: 'המשפטים מאפליקציית התרגול Band II (נכתבו לתרגול, לא רשימה רשמית)' });
}
function buildOne(sess, it, w) {
  const norm = x => x.toLowerCase().replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim();
  return new Promise(resolve => {
    const pieces = it.tiles; let order = shuffle(pieces.map((_, i) => i)); const got = []; let tries = 0, lock = false;
    const line = h('div.slots.words', { dir: 'ltr' }), bank = h('div.bank', { dir: 'ltr' });
    const render = () => {
      put(line, got.map((i, k) => h('button.slot.full', { onclick: () => { if (!lock) { got.splice(k, 1); render(); } } }, pieces[i])));
      put(bank, order.map(i => h('button.ltr.wtile', { disabled: got.includes(i), onclick: () => { if (lock) return; got.push(i); sfx('tap'); render(); if (got.length === pieces.length) check(); } }, pieces[i])));
    };
    const check = () => {
      const s = norm(got.map(i => pieces[i]).join(' '));
      if (it.ans.map(norm).includes(s)) { lock = true; line.classList.add('solved'); line.append(h('span.mark.ok', ic('check'))); announce('נכון'); tries ? (sfx('ok'), sess.ok++) : sess.right(w, line); sess.later(() => resolve(tries === 0), 900); }
      else if (++tries < 2) { lock = true; sess.wrong(w, line); line.classList.add('miss'); line.append(h('span.mark.no', ic('x'))); announce('לא בדיוק – נסו שוב'); toast('כמעט! נסו שוב 💪', 1100); sess.later(() => { line.classList.remove('miss'); got.length = 0; lock = false; render(); }, 600); }
      else { lock = true; sess.wrong(null, line); line.classList.add('miss'); put(line, h('div.reveal', { lang: 'en' }, it.s), h('span.mark.no', ic('x'))); announce('התשובה: ' + it.s); sess.later(() => resolve(false), 2000); }
    };
    render();
    put(sess.body, h('div.spell', h('div.qhint', 'סדרו את המילים למשפט'), h('div.he.big', it.he), line, bank));
  });
}

// ---------- 📇 flashcards (self-graded SRS) ----------
export async function cards(sess, words) {
  let knew = 0;
  for (let k = 0; k < words.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / words.length);
    const w = words[k], heFirst = k % 2 === 1;
    const ok = await new Promise(resolve => {
      const back = h('div.cback', h('div.he.big', w.he, audioBtn(w, 'he')), h('div.word', en(w.en), audioBtn(w)), w.m && h('div.mhint', en(`(${w.m})`)), h('div.pos', posHe(w.pos)));
      const front = heFirst ? h('div.he.big', w.he) : h('div.word.big', en(w.en), audioBtn(w));
      const btns = h('div.row.navbtns', h('button.btn.big.ghost', { onclick: () => { sess.wrong(w, card); resolve(false); } }, '😕 עוד לא'), h('button.btn.big.primary', { onclick: () => { sess.right(w, card); resolve(true); } }, '😎 ידעתי'));
      const card = h('button.card.flash', { 'aria-label': 'הפכו את הכרטיס', onclick: () => { if (card.classList.contains('flipped')) return; card.classList.add('flipped'); card.append(back); sess.body.querySelector('.q').append(btns); if (heFirst) playWord(w, 'en'); } },
        h('div.emoji.huge', { 'aria-hidden': 'true' }, w.e || '✨'), front, h('div.qhint', 'חשבו על התשובה ולחצו להפוך'));
      put(sess.body, h('div.q', card, counter(k + 1, words.length)));
      if (!heFirst) sess.later(() => playWord(w, 'en'), 100);
    });
    if (ok) knew++;
    await sess.wait(250);
  }
  sess.progress(1); const acc = words.length ? knew / words.length : 1;
  return sess.summary({ acc, stars: starsFor(acc) });
}

// ---------- ⌨️ forgiving typing quiz ----------
export function lev(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
const clean = s => s.toLowerCase().replace(/[’`]/g, "'").replace(/\([^)]*\)/g, '').replace(/\bsth\b|\bsb\b|\bsomething\b|\bsomeone\b/g, '').replace(/[^a-z' -]/g, ' ').replace(/^to /, '').replace(/\s+/g, ' ').trim();
/** 'ok' exact (ignoring case/“to ”/sth), 'near' one small typo, false otherwise */
export function checkTyped(input, w) {
  const a = clean(input); if (!a) return false;
  const targets = w.en.split(/\s*(?:\/|\bor\b)\s*/).map(clean).filter(Boolean);
  if (targets.includes(a)) return 'ok';
  if (targets.some(t => t.length >= 4 && lev(a, t) <= 1)) return 'near';
  return false;
}
export async function typing(sess, words) {
  let first = 0;
  for (let k = 0; k < words.length; k++) {
    if (sess.dead) return sess.summary({ stars: 0 });
    sess.progress(k / words.length);
    const w = words[k];
    const ok = await new Promise(resolve => {
      const inp = h('input.name.typein', { dir: 'ltr', lang: 'en', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'הקלידו באנגלית' });
      const fb = h('div.fb', { 'aria-live': 'polite' });
      let tries = 0, done = false;
      const submit = () => {
        if (done) return; const r = checkTyped(inp.value, w);
        if (r) { done = true; inp.classList.remove('miss'); sess.right(w, inp); put(fb, r === 'near' ? h('span', '✅ כמעט מושלם – הכתיב: ', en(w.en)) : h('span', '✅ ', en(w.en))); playWord(w, 'en'); sess.later(() => resolve(tries === 0), r === 'near' ? 1600 : 800); }
        else if (++tries < 2) { sess.wrong(null, inp); inp.classList.add('miss'); put(fb, h('span.mark.no', ic('x')), ` לא בדיוק. רמז: מתחיל ב־`, en(w.en.slice(0, 2) + '…')); inp.select(); }
        else { done = true; sess.wrong(w, inp); inp.classList.add('miss'); put(fb, h('span.mark.no', ic('x')), h('span', ' התשובה: ', en(w.en))); playWord(w, 'en'); sess.later(() => resolve(false), 1900); }
      };
      inp.addEventListener('keydown', e => e.key === 'Enter' && submit());
      put(sess.body, h('div.q', h('div.prompt', h('div.qhint', 'איך כותבים באנגלית?'), wordHead(w), h('div.he.big', w.he), w.m && h('div.mhint', en(`(${w.m})`))),
        inp, h('div.row.navbtns', h('button.btn.ghost', { onclick: () => { inp.value = ''; tries = 1; submit(); } }, 'לא יודע/ת'), h('button.btn.primary', { onclick: submit }, 'בדיקה ✓')), fb));
      setTimeout(() => inp.focus(), 30);
    });
    if (ok) first++;
  }
  sess.progress(1); const acc = words.length ? first / words.length : 1;
  return sess.summary({ acc, stars: starsFor(acc) });
}
