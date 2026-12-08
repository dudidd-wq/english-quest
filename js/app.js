// English Quest – screens & navigation
import { $, h, put, en, shuffle, dayNum, fmtDay, toast, download, nWords, reduced, posHe, ic, num, heMixed } from './util.js';
import { S, save, on, T, stageRec, today, dueWords, level, levelXp, gainCoins, touchStreak, streakNow, checkAch, ACH, isMastered, replaceState, resetAll, exportState, unlock, ensureDaily, bumpDaily, beatRival, AURAS, TITLES, profiles, curProfileId, createProfile, switchProfile, leaveProfile, deleteProfile } from './store.js';
import { skinOf, chapterMeta, tone, calmCopy, setOnTrackLoad, TRACKS, GRADES, GRADE_GROUPS, LEVELS, levelsFor, validLevel, isEarly, gradeTracks, themeOf, gradeLabel, WORLDS, worldsFor, worldAt, isAdultTrack, PER_WORLD, chapterEnd, D, W, loadTrack, stageWords, world, worldOf } from './data.js';
import { sayUi, spellingOpen, untimed, GAMES, practiceFor, missionPool, theme, Session, intro, match, listen, pics, scramble, fill, memory, blitz, boss, forms, formsPool, familyItems, reading, talk, cards, typing } from './games.js';
import * as B from './backup.js';
import { playWord, sfx, prefetch, stop as stopAudio, hasClip, audioUrl, onRobo } from './audio.js';

const app = $('#app');
const FREE_AV = ['🦊', '🐼', '🦁', '🐯', '🐸', '🐙', '🦄', '🐧', '🦉', '🐨', '🤖', '👾', '⭐', '🔷'];
const ADULT_AV = ['📘', '🎓', '🧭', '💡', '🌐', '⬛'];   // abstract avatars for post-12 (offered first, nothing removed)
const freeAv = p => skinOf(p) === 'adult' ? [...ADULT_AV, ...FREE_AV] : FREE_AV;
const SHOP_AV = [['🦖', 60], ['🐳', 60], ['🦩', 60], ['🐝', 60], ['🦈', 80], ['🐢', 80], ['🦋', 80], ['🐲', 120], ['🚀', 120], ['🛸', 150], ['🌈', 150], ['💎', 250]];
const POWERS = [['hint', '💡', 'רמז', 'חושף אות במשחק האיות', 20], ['heart', '❤️', 'לב נוסף', 'לב רביעי בקרב בוס', 30], ['freeze', '🧊', 'הקפאת רצף', 'שומר על הרצף אם פספסתם יום אחד', 50]];
let session = null;

// ---------- celebrations ----------
/** a card button plus its spoken-instruction button (grades 3–6) side by side; the card alone when there is no voice-over */
const withSay = (btn, sb) => sb ? h('div.sayrow', btn, sb) : btn;
function applyBig() { document.documentElement.classList.toggle('big', !!S.settings.big); }
/** "animations & effects" off → html.calm; reduced() then returns true everywhere (confetti, sparks, shake, bob, floaty) */
function applyCalm() { document.documentElement.classList.toggle('calm', S.settings.juice === false); }
const SKINS = ['theme-kids', 'theme-arcade', 'theme-bagrut', 'theme-adult', 'kids-tiny', 'kids-older', 'theme-parent', 'neutral'];
const META = { kids: '#eaf4ff', arcade: '#07071a', bagrut: '#0d1b2a', 'adult-light': '#f6f7f9', 'adult-dark': '#111827', parent: '#f4f6f9', neutral: '#07071a' };   // = --bg of each token block
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
/** visual skin only (skinOf); gameplay keeps using themeOf/theme(). draft = onboarding profile before it exists. */
const skin = () => skinOf(S.profile);
const say = str => calmCopy(str, skin());
function applyTheme(draft) {
  const p = draft || S.profile, el = document.documentElement, c = el.classList;
  c.remove(...SKINS); el.removeAttribute('data-scheme');
  if (S.settings) { applyBig(); applyCalm(); }   // every profile path (launcher, restore, new profile) re-applies big + calm
  if (!p || !p.grade) { c.add('neutral'); setMeta(META.neutral); return; }
  const k = skinOf(p), g = +p.grade; c.add('theme-' + k);
  if (k === 'kids' && g <= 2) c.add('kids-tiny'); if (k === 'kids' && g >= 5) c.add('kids-older');
  if (k === 'adult') { const sc = S.settings.scheme || 'auto', dark = sc === 'dark' || (sc === 'auto' && darkMQ.matches); el.dataset.scheme = dark ? 'dark' : 'light'; }
  const parent = !draft && /^#\/parent/.test(location.hash);
  if (parent) c.add('theme-parent');
  setMeta(parent ? META.parent : k === 'adult' ? META['adult-' + el.dataset.scheme] : META[k]);
}
function setMeta(col) { document.querySelector('meta[name=theme-color]')?.setAttribute('content', col); }
darkMQ.addEventListener?.('change', () => { if (skin() === 'adult' && (S.settings.scheme || 'auto') === 'auto') applyTheme(); });
applyBig(); applyCalm(); applyTheme();
// 🤖 flag: a word without a recording is read by the browser voice – always visible to the learner/parent
let roboT = 0;
onRobo((w, lang) => {
  const el = document.getElementById('robo'); if (el) { el.hidden = false; clearTimeout(roboT); roboT = setTimeout(() => { el.hidden = true; }, 2600); }
});
/** one short celebration (≤1.5s) under the content; never for bagrut/adult, never with reduced motion / calm */
function confetti(n = 70) {
  if (notes || reduced() || !S.profile || ['bagrut', 'adult'].includes(skin())) return;   // no confetti while a result is being scored (it is in-flow there)
  const box = h('div.confetti', { 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) box.append(h('i.c' + (i % 6), { style: { left: Math.random() * 100 + '%', animationDelay: Math.random() * .3 + 's', animationDuration: .9 + Math.random() * .3 + 's', transform: `rotate(${Math.random() * 360}deg)` } }));
  document.body.append(box); setTimeout(() => box.remove(), 1600);
}
const banners = [];
let notes = null;   // while a game is being scored: achievement messages go into the result screen (in-flow), not floating banners
function banner(icon, title, sub) {
  if (kidsTiny()) { title = '🎉'; sub = (sub || '').replace(/[^\p{Extended_Pictographic}\uFE0F\s]/gu, '').trim() || null; }   // grades 1–2 can't read yet: icons only (review #4)
  if (notes) return void notes.push([icon, title, sub]);
  banners.push([icon, title, sub]); if (banners.length === 1) showBanner();
}
function showBanner() {
  const [icon, title, sub] = banners[0];
  const b = h('div.banner', { role: 'status' }, h('div.bicon', { 'aria-hidden': 'true' }, icon), h('div', h('b', num(title)), sub && h('div', num(sub))));
  document.body.append(b); setTimeout(() => { b.classList.add('out'); setTimeout(() => { b.remove(); banners.shift(); if (banners.length) showBanner(); }, 300); }, 2300);
}
on((type, d) => {
  if (type === 'level') { sfx('level'); confetti(40); banner('⬆️', `עליתם לרמה ${d}!`, 'כל הכבוד, ממשיכים ככה'); }
  if (type === 'goal') { sfx('win'); kidsTiny() ? banner('🎯', '🎉', '🪙🪙🪙') : banner('🎯', 'הגעתם ליעד היומי!', '+25 מטבעות 🪙'); }   // grades 1–2: icons only (review #4)
  if (type === 'ach') { sfx('coin'); banner(d[1], `הישג חדש: ${say(d[2])}`, say(d[3]) + ' · +15 🪙'); }
  if (type === 'freeze') banner('🧊', 'הקפאת הרצף הצילה את הרצף שלכם!');
  if (type === 'daily') { sfx('streak'); confetti(50); banner('☀️', 'אתגר היום הושלם!', '+40 מטבעות 🪙'); }
  if (type === 'rival') { sfx('win'); banner(calmSkin() ? '🏅' : '👻', say('ניצחתם את הצל!'), d.field === 'bestBlitz' ? `בליץ: ${d.value}` : `${calmSkin() ? 'רצף' : 'קומבו'}: ${d.value}`); }
  if (type === 'streak' && d >= 3) { sfx('streak'); banner('🔥', `רצף של ${d} ימים!`, 'תמשיכו כך'); }
});

// ---------- shared bits ----------
// a derived track whose stage layout changed (eq-3.4: confusable words split, known words moved to fast review):
// word progress is keyed by n and is kept; stage stars are carried over by words (review #2 #12): a new stage is
// cleared when every old stage holding its words was cleared, with the lowest of their star counts.
export function remapStages(old, prev, stages) {
  const where = new Map(); prev.forEach((s, i) => s.forEach(n => where.set(n, i))); const out = {};
  stages.forEach((s, j) => {
    const olds = [...new Set(s.map(n => where.get(n)).filter(i => i != null))]; if (!olds.length) return;
    const recs = olds.map(i => old[i]);
    if (recs.every(r => r && r.cleared)) out[j] = { games: {}, stars: Math.min(...recs.map(r => r.stars || 0)), cleared: true, plays: Math.max(...recs.map(r => r.plays || 0)) };
  });
  return out;
}
setOnTrackLoad(d => {
  if (!d.layout || !S.profile) return; const t = T(d.track);
  if (t.layout !== d.layout) {
    const had = Object.keys(t.stages).length;
    if (had) t.stages = d.prev && (t.layout || '') === d.prev.layout ? remapStages(t.stages, d.prev.stages, d.stages) : {};
    t.layout = d.layout; save();
  }
});
const isUnlocked = i => i === 0 || stageRec(i - 1).cleared || (D.fast != null && i >= D.fast);   // fast-review stages (words known from the MoE Bands) are optional
const currentStage = () => { let i = 0; while (i < D.stages.length - 1 && stageRec(i).cleared) i++; return i; };
const practiceDone = i => practiceFor(i).filter(g => stageRec(i).games[g]).length;
const starsTxt = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const calmSkin = () => ['bagrut', 'adult'].includes(skin());
let hudRO = null;
/** keeps --hud = the real HUD height (sticky .mapbar sits right under it, also with big text / wrapping names) */
function watchHud(el) {
  hudRO?.disconnect();
  if (!('ResizeObserver' in window)) return document.documentElement.style.setProperty('--hud', el.offsetHeight + 'px');
  hudRO = new ResizeObserver(() => { if (el.isConnected) document.documentElement.style.setProperty('--hud', Math.round(el.getBoundingClientRect().height) + 'px'); });
  hudRO.observe(el);
}
function hud() {
  const L = level(), a = levelXp(L), b = levelXp(L + 1), d = today(), goal = S.settings.goal, gp = Math.min(1, d.xp / goal);
  const aura = S.cosmetics?.aura || 'none';   // bagrut/adult: CSS renders auras as a single-colour frame, no glow
  const title = S.cosmetics?.title || '';
  const st = streakNow(), calm = calmSkin();
  const el = h('header.hud',
    h('button.avatar-btn' + (aura !== 'none' ? '.aura-' + aura : ''), { 'aria-label': calm ? `הפרופיל שלי (רמה ${L})` : `${L} – הפרופיל שלי (רמה ${L})`, onclick: () => go('#/me') }, h('span.av', { 'aria-hidden': 'true' }, S.profile.avatar), !calm && h('span.lvl', { 'aria-hidden': 'true' }, L)),
    h('div.xpbox', h('div.xpline', h('b.pname', S.profile.name + (title ? ' · ' + say(title) : '')), calm && h('span.lvltxt', `רמה ${L}`)),
      h('div.xpbar', { role: 'progressbar', 'aria-label': 'התקדמות לרמה הבאה', 'aria-valuemin': 0, 'aria-valuemax': b - a, 'aria-valuenow': S.xp - a }, h('div', { style: { width: ((S.xp - a) / (b - a)) * 100 + '%' } })),
      !kidsTiny() && h('small.xptxt', num(`${S.xp - a} / ${b - a} XP`))),   // grades 1–2: bar only, no level/XP text
    h('div.stat.streak' + (st ? '.on' : '.off'), { role: 'img', 'aria-label': `רצף ימים: ${st}`, title: 'רצף ימים' }, ic('fire'), h('b', { 'aria-hidden': 'true' }, st)),
    h('div.stat.coins', { role: 'img', 'aria-label': `מטבעות: ${S.coins}`, title: 'מטבעות' }, ic('coin'), h('b', { 'aria-hidden': 'true' }, S.coins)),
    h('div.goal' + (gp >= 1 ? '.done' : ''), { role: 'img', 'aria-label': gp >= 1 ? 'היעד היומי הושלם' : `יעד יומי: ${Math.round(gp * 100)}%`, title: 'יעד יומי', style: { '--p': gp * 360 + 'deg' } }, ic(gp >= 1 ? 'check' : 'target')));
  watchHud(el);
  return el;
}
let navRO = null;
/** keeps --nav = the real bottom-bar height (big text / 200% zoom make it taller), so the last item on a screen can scroll clear of it */
function watchNav(el) {
  navRO?.disconnect();
  if (!('ResizeObserver' in window)) return;
  navRO = new ResizeObserver(() => { if (!el.isConnected) return; const r = el.getBoundingClientRect(); if (r.height && r.height < innerHeight / 2) document.documentElement.style.setProperty('--nav', Math.ceil(r.height) + 'px'); });   // the desktop rail is full-height: leave --nav alone
  navRO.observe(el);
}
function nav(active) {
  const it = (hash, icon, txt) => h('a.navi' + (active === hash ? '.on' : ''), { href: hash, ...(active === hash ? { 'aria-current': 'page' } : {}) }, ic(icon), h('span.lbl', txt));
  const el = h('nav.bottom', { 'aria-label': 'ניווט ראשי' }, it('#/map', 'map', 'מפה'), it('#/study', 'study', 'לימוד'), it('#/ach', 'ach', 'הישגים'), it('#/shop', 'shop', 'חנות'), it('#/me', 'me', 'פרופיל'));
  watchNav(el);
  return el;
}
const TITLES_DOC = { mapv: 'מפה', stagev: 'שלב', studyv: 'לימוד', achv: 'הישגים', shopv: 'חנות', mev: 'פרופיל', parentv: 'אזור הורים', result: 'תוצאה', onb: 'ברוכים הבאים' };
/** render a screen; move focus to its heading (screen readers hear the new screen) and update document.title */
let lastScreen = '';
function screen(cls, ...kids) {
  // an in-place re-render (filter chip, buy, equip, setting on the same route) keeps scroll and puts focus back on the same control
  const key = location.hash + '|' + cls, same = key === lastScreen; lastScreen = key;
  const a = same && document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  const sig = a && [a.tagName, a.getAttribute('aria-label') || a.textContent.trim().slice(0, 40)].join('|'), y = window.scrollY;
  stopAudio(); const sc = h('div.screen.' + cls, ...kids); put(app, sc);
  document.title = `${TITLES_DOC[cls] || 'English Quest'} · English Quest`;
  if (same) {
    window.scrollTo(0, y);
    const back = sig && [...sc.querySelectorAll(a.tagName)].find(e => [e.tagName, e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40)].join('|') === sig);
    if (back) try { back.focus({ preventScroll: true }); } catch {}
    return;
  }
  app.scrollTop = 0; window.scrollTo(0, 0);
  focusHeading(sc);
}
function focusHeading(root) {
  const inp = root.querySelector('input.name:not(.search)');   // name step / parent gate: the field itself takes focus
  if (inp) { if (document.activeElement !== inp) try { inp.focus({ preventScroll: true }); } catch {} return; }
  const hd = root.querySelector('h1, h2'); if (!hd) return;
  hd.tabIndex = -1; try { hd.focus({ preventScroll: true }); } catch {}
}
export function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

const LEVEL_CARDS = [[3, '📗', 'Band II (חזרה ושליטה במילים של חטיבת הביניים)'], [4, '📘', 'Band III Core I'], [5, '📕', 'Band III Core I + Core II']];
const LEVEL_CARDS13 = [['acad', '🎓', 'מילים אקדמיות (NAWL) – לקריאת מאמרים, אוניברסיטה ופרק האנגלית בפסיכומטרי'], ['tech', '💻', 'אנגלית של מדעי המחשב והייטק (NCSAWL)'], ['c1', '🔷', 'מילים ברמת C1 – שלב ביניים אחרי 5 יח״ל'], ['c2', '💎', 'מילים מתקדמות ברמת C2 – לקראת אנגלית ברמת שפת אם']];
const gname = g => +g === 13 ? GRADES[13] : 'כיתה ' + GRADES[g];
/** grade buttons grouped by school stage; all look the same – only the learner's own chosen grade (`cur`) is highlighted */
function gradePicker(cur, pick, small = false) {
  return h('div.gradegroups' + (small ? '.small' : ''), GRADE_GROUPS.map(([label, gs]) => h('div.gradegroup',
    h('div.gglabel', label),
    h('div.gradegrid' + (small ? '.small' : ''), gs.map(g => h('button.gradebtn' + (+g === 13 ? '.wide' : '') + (+g === +cur ? '.on' : ''), { 'aria-label': gname(g), 'aria-pressed': String(+g === +cur), onclick: () => pick(+g) }, GRADES[g]))))));
}
// ---------- onboarding: who's playing → grade → (bagrut level) → name + avatar ----------
function onboarding(step = profiles().length ? 'who' : 0, draft = {}) {
  lastScreen = '';   // every onboarding step is a new screen (same hash and class): focus its heading
  const next = s => onboarding(s, draft);
  applyTheme(step === 'level' || step === 1 ? draft : null);   // the age skin appears as soon as the grade is chosen
  if (step === 'who') return screen('onb', h('div.splash',
    h('div.logo-emoji.bob', { 'aria-hidden': 'true' }, '🚀'), h('h1', 'English Quest'), h('h2.h3', 'מי משחק עכשיו?'),
    h('div.wholist', profiles().map(p => h('button.track-card', { onclick: async () => { sfx('tap'); switchProfile(p.id); applyTheme(); if (location.hash === '#/map') route(); else go('#/map'); } },
      h('div.temoji', p.avatar), h('div', h('b', p.name), h('div.small.muted', gradeLabel(p)))))),
    h('button.btn.ghost.wide', { onclick: () => { sfx('tap'); next(0); } }, '➕ שחקן/ית חדש/ה'),
    h('button.btn.ghost.wide.small', { onclick: () => restoreView() }, '🛟 שחזור מגיבוי')));
  if (step === 0) return screen('onb', h('div.splash',
    h('div.logo-emoji.bob', { 'aria-hidden': 'true' }, '🚀'), h('h1', 'English Quest'), h('p.lead', 'משחק מילים באנגלית · כיתות א׳–י״ב ואחרי התיכון'),
    h('p.muted.small', 'על בסיס רשימות המילים של משרד החינוך (ג׳–י״ב) ותוכן נגזר מרשימות פתוחות (א׳–ב׳, אותיות, ואחרי י״ב) · 2–4 דקות לסיבוב'),
    h('h2.h3', 'באיזו כיתה את/ה?'),
    gradePicker(null, g => { draft.grade = g; sfx('tap'); next(g >= 10 ? 'level' : 1); }),
    profiles().length > 0 ? h('button.btn.ghost.wide', { onclick: () => next('who') }, [ic('back'), ' חזרה לבחירת שחקן'])
      : h('button.btn.ghost.wide.restore-entry', { onclick: () => restoreView() }, '🛟 כבר שיחקתם? שחזור מגיבוי (קובץ או קוד)')));
  if (step === 'level') return screen('onb', h('h2', draft.grade === 13 ? 'אחרי י״ב · איזו אנגלית?' : `כיתה ${GRADES[draft.grade]} · כמה יחידות?`), h('p.muted', 'אפשר לשנות בכל רגע בפרופיל'),
    (draft.grade === 13 ? LEVEL_CARDS13 : LEVEL_CARDS).map(([lv, icon, d]) =>
      h('button.track-card', { onclick: () => { draft.level = lv; sfx('tap'); next(1); } }, h('div.temoji', icon), h('div', h('b', LEVELS[lv]), h('div.small.muted', d)))),
    h('button.btn.ghost.wide', { onclick: () => next(0) }, ic('back'), ' חזרה'));
  if (step === 1) {
    const inp = h('input.name', { id: 'nick', maxlength: 14, placeholder: tone('nick', skinOf(draft)), value: draft.name || '', 'aria-label': 'כינוי', oninput: e => { draft.name = e.target.value; } });
    const finish = async (av) => {
      const v = (inp.value || draft.name || '').replace(/[<>]/g, '').trim() || 'שחקן';
      sfx('win');
      const level = validLevel(draft.grade, draft.level);
      createProfile({ name: v.slice(0, 14), avatar: av, grade: draft.grade, level, track: gradeTracks(draft.grade, level)[0], created: Date.now() });
      applyTheme(); confetti(40); await loadTrack(S.profile.track); go('#/map');
    };
    screen('onb', h('h2', 'כינוי + דמות'), h('p.muted', `${gname(draft.grade)} · פחות מ־10 שניות ויוצאים למשחק`),
      h('label.flabel', { for: 'nick' }, 'כינוי'), inp, h('p.flabel', { id: 'avl' }, 'בחרו דמות כדי להתחיל'),
      h('div.avgrid', { role: 'group', 'aria-labelledby': 'avl' }, freeAv(draft).map(a => h('button.avpick', { 'aria-label': 'דמות ' + a, onclick: () => finish(a) }, a))),
      h('button.btn.ghost.wide', { onclick: () => next(draft.grade >= 10 ? 'level' : 0) }, ic('back'), ' חזרה'));
    return setTimeout(() => inp.focus(), 40);
  }
}
/** a grade can cover two official lists (e.g. ה׳, ח׳) – let the learner switch */
function trackToggle() {
  const ts = gradeTracks(S.profile.grade, S.profile.level);
  if (ts.length < 2) return null;
  return h('div.ttoggle', { role: 'group', 'aria-label': 'רשימת מילים' }, ts.map(k => h('button' + (k === S.profile.track ? '.on' : ''), { onclick: async () => {
    if (k === S.profile.track) return; S.profile.track = k; save(true); sfx('whoosh'); await loadTrack(k); route(); } }, TRACKS[k].emoji + ' ', en(TRACKS[k].band))));
}

// ---------- world map ----------
// review #2 (fun & feel, post-12): adult-style progress on the word list instead of only islands and coins
const LIST_LABEL = { acad: 'רשימת NAWL', tech: 'אנגלית טכנית', c1: 'רמת C1 (CEFR)', c2: 'רמת C2 (CEFR)' };
function adultProgress() {
  const N = D.words.length, recs = D.words.map(w => T().words[w.n]), seen = recs.filter(Boolean).length, m = recs.filter(isMastered).length;
  const pct = Math.round(m / N * 100), next = [10, 25, 50, 75, 100].find(x => x > pct) || 100;
  const chapters = Array.from({ length: D.worlds }, (_, wi) => wi).filter(wi => { const a = wi * PER_WORLD, b = chapterEnd(wi); for (let i = a; i < b; i++) if (!stageRec(i).cleared) return false; return true; }).length;
  return h('div.aprog', h('div.aprow', h('b', '📈 ', LIST_LABEL[D.track] || 'הרשימה'), h('span', num(`${m}/${N} מילים בשליטה · ${pct}%`))),
    h('div.abar', h('div', { style: { width: pct + '%' } }), h('i', { style: { insetInlineStart: next + '%' } })),
    h('div.muted.small', num(`נלמדו ${seen} · פרקים שהושלמו ${chapters}/${D.worlds} · היעד הבא: ${next}% מהרשימה`)));
}
/** review #3 #6: grades 1–2 (pre-readers) */
const kidsTiny = () => +(S.profile?.grade || 7) <= 2;
const openCh = new Map();   // bagrut/adult: chapters the learner expanded (per track, this session)
function mapView() {
  const cur = currentStage(); const due = dueWords(); const daily = ensureDaily();
  const sk = skin(), chapters = sk === 'bagrut' || sk === 'adult', curW = worldOf(cur);
  // review #3 #6 / #5: grades 1–2 can't read yet – no rival card or daily-challenge card at all (was: until 3 stages cleared)
  const path = h('div.map' + (chapters ? '.chapters' : '.trailmap'));
  const opened = openCh.get(D.track) || new Set([curW]); openCh.set(D.track, opened);
  for (let wi = 0; wi < D.worlds; wi++) {
    const M = chapterMeta(wi, sk), fastCh = D.fast != null && wi * PER_WORLD >= D.fast, from = wi * PER_WORLD, to = chapterEnd(wi);
    const cleared = Array.from({ length: to - from }, (_, k) => stageRec(from + k).cleared).filter(Boolean).length;
    const locked = !isUnlocked(from), isOpen = !chapters || opened.has(wi);
    const prog = h('span.wprog', num(`${cleared}/${to - from}`));
    const head = h('div.wbanner', h('span.wicon', { 'aria-hidden': 'true' }, M.icon), h('div.wname', h('small', chapters ? num(M.sub) : `${M.label} ${wi + 1}`), h(chapters ? 'h3.wtitle' : 'b', M.name)), prog);
    const grid = h('div' + (chapters ? '.chgrid' : '.trail-nodes'), { id: 'ch' + wi, ...(isOpen ? {} : { hidden: true }) });
    const sec = h('section.world' + (chapters ? '.chapter' : '') + (locked ? '.locked' : '') + (isOpen && chapters ? '.open' : '') + (wi === curW ? '.current' : ''), { style: { '--c1': M.bg[0], '--c2': M.bg[1] }, 'aria-label': `${M.name}${chapters ? '' : ' – ' + M.label + ' ' + (wi + 1)}` });
    if (chapters) {
      const tg = h('button.chtoggle', { 'aria-expanded': String(isOpen), 'aria-controls': 'ch' + wi, onclick: () => {
        const o = !opened.has(wi); o ? opened.add(wi) : opened.delete(wi); grid.hidden = !o; tg.setAttribute('aria-expanded', String(o)); sec.classList.toggle('open', o); sfx('tap'); } },
        head, h('span.chev', { 'aria-hidden': 'true' }), h('div.cbar', { 'aria-hidden': 'true' }, h('div', { style: { width: cleared / (to - from) * 100 + '%' } })));
      sec.append(tg);
    } else sec.append(head);
    if (M.story && !chapters) sec.append(h('p.wstory', M.story));
    const sepAt = fastCh ? -1 : D.fast;   // a ⚡ chapter already says so in its banner
    for (let i = from; i < to; i++) {
      const r = stageRec(i), un = isUnlocked(i), k = i - from;
      const off = chapters ? 0 : Math.sin(k * 1.1) * 32;
      const node = h('button.node' + (r.cleared ? '.done' : un ? '.open' : '.lock') + (i === cur ? '.cur' : ''), {
        ...(un ? {} : { tabindex: '-1' }),   // review #5: locked stages are not tab stops (still announced/clickable)
        style: chapters ? {} : { '--tx': off + '%', transform: `translateX(${off}%)` },   // name = visible text + sr-only details (WCAG 2.5.3)
        onclick: () => un ? (sfx('tap'), go('#/stage/' + i)) : (sfx('bad'), toast(tone('lockedStage', sk))) },
        h('span.num', (D.fast != null && i >= D.fast ? '⚡' : '') + (i + 1)), !un && h('span.lockb', ic('lock')), r.cleared && h('span.nstars', { 'aria-hidden': 'true' }, starsTxt(r.stars)),
        i === cur && !chapters && h('span.me', { 'aria-hidden': 'true' }, S.profile.avatar), i === cur && h('span.bubble', r.plays ? 'ממשיכים!' : 'התחילו כאן!'), h('span.sr-only', ` – שלב ${i + 1}` + (r.cleared ? ` · ${r.stars} כוכבים` : '') + (un ? '' : ' (נעול)')));
      if (i === sepAt) grid.append(h('div.fastsep', '⚡ חזרה מהירה – מילים שכבר פגשתם ברשימות של משרד החינוך. פתוח תמיד, אפשר לדלג.'));
      grid.append(node);
    }
    sec.append(grid, h('div.gate', h('span.gboss', { 'aria-hidden': 'true' }, M.boss), h('small', sk === 'bagrut' ? M.bossName : `${M.bossLabel}: ${M.bossName}`)));
    path.append(sec);
  }
  const dailyGo = () => {
    if (daily.done) return toast('✅ אתגר היום כבר הושלם – חזרו מחר!');
    sfx('tap');
    if (!untimed() && (daily.kind === 'blitz_ok' || daily.kind === 'perfect')) go('#/play/' + cur + '/blitz');
    else if (daily.kind === 'boss') go('#/play/' + cur + '/boss');
    else go('#/stage/' + cur);
  };
  const bag = theme() === 'bagrut';
  const rival = !kidsTiny() && (chapters
    ? h('div.rival-chip', h('b', tone('rival', sk)), ...(untimed() ? [] : [' · בליץ ', h('bdi', S.rival.bestBlitz)]), ' · רצף ', h('bdi', S.rival.bestCombo))
    : h('div.rival-chip', tone('rival', sk), S.rival.name, ...(untimed() ? [] : [' · בליץ ', h('bdi', S.rival.bestBlitz)]), calmSkin() ? ' · רצף ' : ' · קומבו ', h('bdi', S.rival.bestCombo), sayUi(11101)));
  const side = h('div.side',
    rival,
    !kidsTiny() && withSay(h('button.daily-card' + (daily.done ? '.done' : ''), { onclick: dailyGo },   // accessible name = visible text (WCAG 2.5.3)
      h('span.dico', { 'aria-hidden': 'true' }, daily.done ? ic('check') : '☀️'),
      h('span.dtxt', h('b', 'אתגר היום'), h('span.muted.small', say(daily.label || '')), daily.done && h('span.sr-only', ' – הושלם'),
        h('span.dbar', { 'aria-hidden': 'true' }, h('span', { style: { width: (daily.progress / daily.target * 100) + '%' } })))), sayUi(11100)),
    isAdultTrack(D.track) && adultProgress(),
    h('div.mapbar',
      h('button.btn.primary.cta', { onclick: () => { sfx('whoosh'); go('#/stage/' + cur); } }, `משימה · שלב ${cur + 1} `, ic('fwd')), sayUi(11099),
      h('button.btn.review' + (due.length ? '.has' : ''), { 'aria-label': due.length ? `חזרה על ${due.length} מילים` : 'חזרה על מילים (אין כרגע)', onclick: () => due.length ? go('#/review') : toast('אין מילים לחזרה – שחקו! 🎮') }, ic('review'), due.length ? h('b.badge', { 'aria-hidden': 'true' }, due.length) : null)));
  screen('mapv', hud(), h('h1.sr-only', 'מפת השלבים'), trackToggle(),
    bag && h('div.bagrow',
      D.read.length > 0 && h('button.btn.small', { onclick: () => go('#/study/reading') }, '📰 קטע קריאה'),
      familyItems(D.words).length >= 4 && h('button.btn.small', { onclick: () => go('#/study/forms') }, '🧩 משפחות מילים'),
      h('button.btn.small', { onclick: () => go('#/study') }, '📚 כל המילים')),
    h('div.mapgrid', side, h('div.mapmain', path)), nav('#/map'));
  if (!chapters) requestAnimationFrame(() => drawTrails(path));
  const c = $('.node.cur');
  if (c && curW > 0) setTimeout(() => { const r = c.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) c.scrollIntoView({ block: 'center', behavior: 'instant' }); }, 0);
}
/** kids/arcade: a dotted path between node centres, recomputed on resize */
let trailRO = null;
function drawTrails(path) {
  const draw = () => path.querySelectorAll('section.world').forEach(sec => {
    const wrap = sec.querySelector('.trail-nodes'); if (!wrap) return;
    sec.querySelector('svg.trail')?.remove();
    const nodes = [...wrap.querySelectorAll('.node')]; if (nodes.length < 2) return;
    const R = wrap.getBoundingClientRect(), pts = nodes.map(n => { const b = n.getBoundingClientRect(); return [b.left - R.left + b.width / 2, b.top - R.top + b.height / 2]; });
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), pth = document.createElementNS(NS, 'path');
    svg.setAttribute('class', 'trail'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', R.width); svg.setAttribute('height', R.height);
    pth.setAttribute('d', pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '));
    svg.append(pth); wrap.prepend(svg);
  });
  draw(); trailRO?.disconnect();
  if ('ResizeObserver' in window) { let w0 = path.clientWidth; trailRO = new ResizeObserver(() => { if (!path.isConnected) return trailRO.disconnect(); if (path.clientWidth !== w0) { w0 = path.clientWidth; draw(); } }); trailRO.observe(path); }
}

// ---------- stage screen ----------
function nextGame(i) {
  const r = stageRec(i);
  if (!r.games.intro) return 'intro';
  const g = practiceFor(i).find(g => !r.games[g]);
  if (practiceDone(i) >= 2 && !r.cleared) return 'boss';
  return g || 'boss';
}
function pickMission(i) {
  const r = stageRec(i);
  if (!r.games.intro) return 'intro';
  if (practiceDone(i) >= 2 && !r.cleared) return 'boss';
  const MP = missionPool(i), undone = MP.filter(g => !r.games[g]);
  const pool = undone.length ? undone : MP;
  return pool[Math.floor(Math.random() * pool.length)];
}
function stageView(i) {
  if (!isUnlocked(i)) return go('#/map');
  const r = stageRec(i), sk = skin(), M = chapterMeta(worldOf(i), sk), ws = stageWords(i), done = practiceDone(i), rec = nextGame(i);
  const tv = { n: M.n, name: M.bossName };
  prefetch(ws);
  const mission = pickMission(i);
  const left = 2 - done, leftTxt = left === 1 ? 'משחק אחד' : '2 משחקים';
  const card = g => {
    const best = r.games[g] || 0, isBoss = g === 'boss', locked = isBoss && done < 2;
    return h('button.gcard' + (g === rec && g !== mission ? '.rec' : '') + (locked ? '.lock' : '') + (isBoss ? '.bosscard' : ''), {
      ...(locked ? { 'aria-disabled': 'true' } : {}),
      onclick: () => locked ? (sfx('bad'), toast(tone('bossLocked', sk, { k: leftTxt }))) : (sfx('tap'), go(`#/play/${i}/${g}`)) },
      h('span.gicon', { 'aria-hidden': 'true' }, isBoss ? M.boss : GAMES[g].icon),
      h('span.gtxt', h('b', isBoss ? tone('bossCard', sk, tv) : GAMES[g].name), h('small', locked ? tone('bossLocked', sk, { k: leftTxt }) : isBoss ? tone('bossDesc', sk) : g === 'memory' && isEarly(S.profile.grade) ? 'מצאו זוגות של תמונות – כל קלף אומר את המילה' : GAMES[g].desc)),
      locked ? h('span.glock', ic('lock')) : h('span.gstars', best ? h('span', { role: 'img', 'aria-label': `${best} כוכבים` }, starsTxt(best)) : ''));
  };
  const heroTitle = mission === 'boss' ? tone('bossWaits', sk, tv) : 'המשימה שלי';
  const heroSub = mission === 'intro' ? tone('stageSub', sk) : mission === 'boss' ? tone('bossSub', sk) : `${GAMES[mission].name} · כ־2 דקות`;
  const heroBtn = mission === 'boss' ? tone('bossGo', sk) : mission === 'intro' ? tone('introBtn', sk) : [`${GAMES[mission].short} `, ic('fwd')];
  screen('stagev', h('div.shead', { style: { '--c1': M.bg[0], '--c2': M.bg[1] } },
    h('button.icon-btn', { 'aria-label': 'חזרה למפה', onclick: () => go('#/map') }, ic('back')),
    h('div.stitle', h('small', `${M.icon} ${M.name}`), h('h1.h2', `שלב ${i + 1}`)), h('div.sstars', r.cleared ? h('span', { role: 'img', 'aria-label': `${r.stars} כוכבים` }, starsTxt(r.stars)) : '')),
    h('div.mission-hero',
      h('div.mico', { 'aria-hidden': 'true' }, mission === 'boss' ? M.boss : GAMES[mission].icon),
      h('h2.mtitle', heroTitle),
      h('p', heroSub),
      h('button.btn.primary.xl', { onclick: () => { sfx('whoosh'); go(`#/play/${i}/${mission}`); } }, heroBtn)),
    h('div.glist', h('h2.sep', 'או בחרו מצב'), card('intro'), practiceFor(i).map(card), h('h2.sep', tone('bossSep', sk)), card('boss')),
    h('details.wordlist', h('summary', `📝 המילים של השלב (${ws.length})`),
      h('div.chips', ws.map(w => { const b = h('button.chip.wchip', { 'aria-label': `${w.en} – ${w.he}`, onclick: () => playWord(w, 'en', b) }, h('span', { 'aria-hidden': 'true' }, w.e), en(w.en), h('small', heMixed(w.he))); return b; }))));
}

// ---------- playing ----------
async function play(i, g) {
  if (g !== 'review' && !isUnlocked(i)) return go('#/map');
  session?.kill();
  const ws = g === 'review' ? null : stageWords(i);
  const sub = g === 'review' ? '' : `שלב ${i + 1}`;
  const sess = session = new Session(app, g, { sub, onQuit: () => quit(), title: g === 'boss' ? tone('bossTitle', skin(), { n: chapterMeta(worldOf(i), skin()).n }) : null });
  const quit = async () => { if (sess.ok + sess.bad > 0 && !(await ask('לצאת מהמשחק? ההתקדמות במשחק הזה לא תישמר', { ok: 'יציאה', cancel: 'ממשיכים לשחק' }))) return; if (session !== sess) return; sess.kill(); go(g === 'review' ? '#/map' : '#/stage/' + i); };
  sess.quit = quit;
  let res;
  if (g === 'intro') res = await intro(sess, ws);
  else if (g === 'match') res = await match(sess, ws);
  else if (g === 'listen') res = await listen(sess, ws);
  else if (g === 'pics') res = await pics(sess, ws);
  else if (g === 'scramble') res = await scramble(sess, ws);
  else if (g === 'fill') res = await fill(sess, i);
  else if (g === 'memory') res = await memory(sess, ws);
  else if (g === 'blitz') res = await blitz(sess, ws);
  else if (g === 'forms') res = await forms(sess, formsPool(i));
  else if (g === 'boss') {
    const extra = S.powers.heart > 0 ? await askHeart() : false;
    if (sess.dead) return;
    if (extra) { S.powers.heart--; save(); }
    res = await boss(sess, ws, { world: chapterMeta(worldOf(i), skin()), hearts: extra ? 4 : 3, stageIdx: i });
  } else if (g === 'review') {
    const due = dueWords().slice(0, 12).map(W).filter(Boolean);
    if (due.length < 1) return go('#/map');
    res = await boss(sess, due, { review: true });
  }
  if (!res || sess.dead) return;
  sess.kill(); session = null;
  finishGame(i, g, res);
}
// study-tab sessions (not tied to a stage): cards / type / talk / reading / forms
const STUDY = new Set(['cards', 'type', 'talk', 'reading', 'forms']);
let studyPick = [];   // words chosen in the study list for cards/type
async function playStudy(g, arg) {
  session?.kill();
  const sess = session = new Session(app, g, { onQuit: () => quit() });
  const quit = async () => { if (sess.ok + sess.bad > 0 && !(await ask('לצאת? ההתקדמות בסבב הזה לא תישמר', { ok: 'יציאה', cancel: 'ממשיכים' }))) return; if (session !== sess) return; sess.kill(); go('#/study'); };
  let res;
  if (g === 'cards') res = await cards(sess, studyPick.length ? studyPick : pickStudyWords(12));
  else if (g === 'type') res = await typing(sess, studyPick.length ? studyPick : pickStudyWords(10));
  else if (g === 'talk') res = await talk(sess, D.talk.length ? shuffle(D.talk).slice(0, 8) : []);
  else if (g === 'reading') { const r = D.read[+arg] || D.read[Math.floor(Math.random() * D.read.length)]; if (!r) return go('#/study'); res = await reading(sess, r); }
  else if (g === 'forms') { const fam = familyItems(D.words), seen = fam.filter(x => T().words[x.w.n]); res = await forms(sess, [...new Set([...shuffle(seen), ...shuffle(fam)])].slice(0, 8)); }
  if (!res || sess.dead) return;
  sess.kill(); session = null;
  finishGame(-1, g, res);
}
/** due first, then the next unseen words in curriculum order, then weakest */
function pickStudyWords(k) {
  const t = T().words, due = new Set(dueWords());
  const a = D.words.filter(w => due.has(w.n)), b = D.stages.flat().map(W).filter(w => w && !t[w.n]), c = D.words.filter(w => t[w.n] && !due.has(w.n)).sort((x, y) => (t[y.n].bad - t[y.n].ok) - (t[x.n].bad - t[x.n].ok));
  return [...new Set([...a, ...b, ...c])].slice(0, k);
}
function askHeart() {
  return new Promise(res => {
    let close;
    const yes = h('button.btn.primary', { 'data-ok': '', onclick: () => close(true) }, 'כן! ❤️');
    close = dialog('div.modal', 'div.mbox', [h('div.huge', { 'aria-hidden': 'true' }, '❤️'), h('h3', 'להשתמש בלב נוסף?'), h('p', `יש לכם ${S.powers.heart}. עם לב נוסף יהיו לכם 4 חיים ${tone('heartIn', skin())}.`),
      h('div.row', yes, h('button.btn.ghost', { onclick: () => close(false) }, 'לא צריך'))], v => res(!!v));
    yes.focus();
  });
}
function finishGame(i, g, res) {
  notes = []; let got = [];   // level-up / goal / achievement / daily / rival messages raised while scoring go into the result screen (in-flow)
  const d = today(); d.games++; d.ms += res.ms; T().ms += res.ms; S.stats.games++;
  touchStreak();
  let cleared = false, worldDone = false, coinsBonus = 0;
  const free = i < 0;
  if (g === 'review') { S.stats.reviews++; coinsBonus = 10; }
  else if (free) { coinsBonus = res.stars; S.stats.missions++; bumpDaily('mission'); }
  else {
    const r = stageRec(i); r.plays++;
    if (g === 'boss') {
      if (res.won) {
        S.stats.bossWins++; if (res.perfect) S.stats.perfectBoss++;
        cleared = !r.cleared; r.cleared = true; r.stars = Math.max(r.stars, res.stars); r.games.boss = Math.max(r.games.boss || 0, res.stars);
        coinsBonus = 10 + 5 * res.stars;
        bumpDaily('boss');
        const wi = worldOf(i), last = chapterEnd(wi) - 1;
        if (cleared && i === last) { worldDone = true; coinsBonus += 50; if (wi === 0) unlock('world1'); }
      }
    } else {
      r.games[g] = Math.max(r.games[g] || 0, res.stars); coinsBonus = res.stars;
      if (g !== 'intro') { S.stats.missions++; bumpDaily('mission'); }
    }
  }
  if (res.maxCombo >= 8) bumpDaily('combo', res.maxCombo);
  if (res.maxCombo >= S.rival.bestCombo) beatRival('bestCombo', res.maxCombo);
  if (g === 'blitz' && res.blitzScore != null) {
    S.stats.blitzBest = Math.max(S.stats.blitzBest || 0, res.blitzScore);
    bumpDaily('blitz_ok', res.ok);
    if (res.blitzScore > S.rival.bestBlitz) beatRival('bestBlitz', res.blitzScore);
  }
  if (res.maxCombo >= 10) bumpDaily('perfect', res.maxCombo);
  try { gainCoins(coinsBonus); save(true); checkAch({ speedy: res.speedy, memory: res.memory, ears: res.ears }); } finally { got = notes || []; notes = null; }
  const won = g !== 'boss' || res.won;
  if (won) { sfx('win'); if (g !== 'intro' && res.stars === 3 || cleared || res.beatGhost) confetti(cleared ? 110 : 60); } else sfx('lose');
  const sk = skin(), M = g === 'review' || free ? null : chapterMeta(worldOf(i), sk), tv = M ? { n: M.n, name: M.bossName } : {};
  const all = res.ok + res.bad, sv = { ok: res.ok, all };
  const isIntro = g === 'intro';
  const title = isIntro ? `היכרות הושלמה · ${nWords(res.words || stageWords(i).length)}` :
    g === 'boss' ? (res.won ? (worldDone ? tone('worldWin', sk, { ...tv, name: M.name }) : tone('bossWin', sk, tv)) : tone('bossLose', sk, tv)) :
    g === 'review' ? (calmSkin() ? 'החזרה הושלמה' : 'חזרה הושלמה! 🦉') : g === 'blitz' ? (res.beatGhost ? (calmSkin() ? `שיא חדש: ${res.blitzScore}` : 'ניצחתם את הצל! 👻') : `בליץ: ${res.blitzScore || 0}`) :
    tone(res.stars === 3 ? 'perfect' : res.stars === 2 ? 'good' : 'okay', sk, sv);
  const nxt = g === 'review' ? null : free ? ['#/study/' + g + (g === 'reading' ? '/' + Math.floor(Math.random() * D.read.length) : ''), 'עוד סבב'] : cleared && i + 1 < D.stages.length ? ['#/stage/' + (i + 1), `לשלב ${i + 2}`] : (() => {
    if (g === 'intro') return ['#/play/' + i + '/' + pickMission(i), 'המשימה הראשונה'];
    const n = nextGame(i);
    if (n === 'boss' && practiceDone(i) >= 2 && !stageRec(i).cleared) return ['#/play/' + i + '/boss', tone('bossBtn', sk)];
    if (n !== g && n !== 'boss') return ['#/play/' + i + '/' + n, `עוד סיבוב · ${GAMES[n].short}`];
    return ['#/play/' + i + '/' + (g === 'blitz' ? 'blitz' : pickMission(i)), 'עוד סיבוב'];
  })();
  const missed = (res.missed || []).map(W).filter(Boolean);
  const icon = isIntro ? '📖' : kidsTiny() ? (!won ? '🤗' : res.stars === 3 ? '🤩' : res.stars === 2 ? '😄' : '🙂') : g === 'boss' ? (res.won ? (calmSkin() ? '✅' : '🏆') : M.boss) : g === 'review' ? '🦉' : GAMES[g].icon;
  const stat = (v, lbl) => h('div', h('b', num(v)), h('small', lbl));
  screen('result', h('div.rbox' + (won ? '.won' : '.lost'),
    got.length > 0 && h('div.rnotes', { role: 'status' }, got.map(([ic0, t, sub]) => h('div.rnote', h('span.bicon', { 'aria-hidden': 'true' }, ic0), h('div', h('b', num(t)), sub && h('div.small', num(sub)))))),
    h('div.rbig' + (kidsTiny() ? '.kbig' : ''), { 'aria-hidden': 'true' }, icon),
    h('h1.h2', kidsTiny() ? title.replace(/\s*[\p{Extended_Pictographic}\uFE0F]+/gu, '').trim() || title : num(title)),
    res.stars > 0 && !isIntro && h('div.rstars', { role: 'img', 'aria-label': `${res.stars} מתוך 3 כוכבים` }, [0, 1, 2].map(k => h('span' + (k < res.stars ? '.on' : ''), { 'aria-hidden': 'true', style: { animationDelay: k * .18 + 's' } }, '★'))),
    !won && h('p', tone('lose', sk)),
    !kidsTiny() && h('div.rstats',
      stat('+' + res.xp + ' XP', 'נקודות ניסיון'),
      h('div', h('b', num('+' + (res.coins + coinsBonus)), ic('coin')), h('small', 'מטבעות')),
      all > 0 && !isIntro && stat(`${res.ok}/${all}`, 'נכונות'),
      res.maxCombo >= 2 && stat(String(res.maxCombo), calmSkin() ? 'רצף נכונות' : 'קומבו')),
    res.note && !kidsTiny() && h('p.note', num(res.note)),
    cleared && i + 1 < D.stages.length && h('p.unlock', ic('lock'), ` שלב ${i + 2} נפתח!`),
    missed.length > 0 && h('div.missed', h('h2.h4', 'מילים לחזרה:'), missed.map(w => { const b = h('button.chip.wchip', { 'aria-label': `${w.en} – ${w.he}`, onclick: () => playWord(w, 'en', b) }, h('span', { 'aria-hidden': 'true' }, w.e), en(w.en), h('small', heMixed(w.he))); return b; })),
    h('div.rbtns',
      nxt && h('button.btn.primary.xl', { onclick: () => go(nxt[0]) }, nxt[1], ' ', ic('fwd')),
      g !== 'intro' && g !== 'review' && !free && h('button.btn' + (nxt ? '.ghost' : '.primary'), { onclick: () => { location.hash = `#/play/${i}/${g}`; route(true); } }, ic('review'), ' שוב עכשיו'),
      h('button.btn.ghost', { onclick: () => go(g === 'review' ? '#/map' : free ? '#/study' : '#/stage/' + i) }, g === 'review' ? 'למפה' : free ? 'ללימוד' : 'לשלב')))
  );
}

// ---------- 📚 study tab: browse & listen, flashcards, typing quiz, conversations, reading ----------
const SF = { q: '', f: 'all', show: 60 };
function studyList() {
  const t = T().words, due = new Set(dueWords()), q = SF.q.trim().toLowerCase();
  return D.words.filter(w => {
    if (q && !w.en.toLowerCase().includes(q) && !w.he.includes(q)) return false;
    const r = t[w.n];
    if (SF.f === 'new') return !r; if (SF.f === 'hard') return r && r.bad > 0; if (SF.f === 'due') return due.has(w.n);
    if (SF.f === 'mast') return r && isMastered(r);
    if (/^[A-D]$/.test(SF.f)) return w.l === SF.f;
    return true;
  });
}
function studyView() {
  const tr = TRACKS[S.profile.track], lists = [...new Set(D.words.map(w => w.l).filter(Boolean))].sort();
  const noEn = D.words.filter(w => !hasClip(w, 'en')).length;
  const listEl = h('div.wlist');
  const draw = () => {
    const ws = studyList();
    put(listEl, h('div.muted.small.wcount', { role: 'status' }, nWords(ws.length)), ws.slice(0, SF.show).map(w => {
      const r = T().words[w.n];
      return h('div.wrow',
        h('span.we', { 'aria-hidden': 'true' }, w.e || '✨'),
        h('div.wtxt', h('div.wen', { dir: 'ltr', lang: 'en' }, h('b', w.en), w.m && h('small', ` (${w.m})`)), h('div.he', heMixed(w.he)), h('small.muted.wmeta', posHe(w.pos), w.l ? [' · ', h('bdi', { dir: 'ltr' }, 'List ' + w.l)] : '', r ? (isMastered(r) ? ' · ✅ בשליטה' : ' · 👀 נלמדה') : '')),
        h('button.say', { 'aria-label': `השמיעו באנגלית: ${w.en}` + (hasClip(w, 'en') ? '' : ' (קול דפדפן)'), onclick: e => playWord(w, 'en', e.currentTarget) }, hasClip(w, 'en') ? ic('speaker') : '🤖'),
        h('button.say.he', { 'aria-label': 'השמיעו בעברית' + (hasClip(w, 'he') ? '' : ' (קול דפדפן)'), onclick: e => playWord(w, 'he', e.currentTarget) }, hasClip(w, 'he') ? 'עב' : '🤖'));
    }), ws.length > SF.show && h('button.btn.ghost.wide', { onclick: () => { SF.show += 120; draw(); } }, `הציגו עוד (${ws.length - SF.show})`));
  };
  const inp = h('input.name.search', { id: 'wsearch', type: 'search', placeholder: 'למשל: apple או תפוח', value: SF.q, oninput: e => { SF.q = e.target.value; SF.show = 60; draw(); } });
  const chip = (k, txt) => h('button.chip' + (SF.f === k ? '.on' : ''), { 'aria-pressed': String(SF.f === k), onclick: () => { SF.f = k; SF.show = 60; studyView(); } }, txt);
  const fromFilter = n => { const ws = studyList(); studyPick = SF.f === 'all' && !SF.q ? [] : shuffle(ws).slice(0, n); };
  const mode = (g, n, extra) => h('button.mode', { onclick: () => { sfx('tap'); if (n) fromFilter(n); go('#/study/' + g); } }, h('span', { 'aria-hidden': 'true' }, GAMES[g].icon), h('b', GAMES[g].short), extra && h('small', extra));
  const modes = [mode('cards', 12), !isEarly(S.profile.grade) && spellingOpen(currentStage()) && mode('type', 10),
      D.talk.length > 0 && mode('talk', 0, `${D.talk.length}`),
      D.read.length > 0 && mode('reading', 0, `${D.read.length} קטעים`),
      familyItems(D.words).length >= 4 && mode('forms', 0)].filter(Boolean);
  screen('studyv', hud(), trackToggle(),
    h('h1.h2.ptitle', 'לימוד · ', en(tr.band)),
    h('div.searchbox', h('label.flabel', { for: 'wsearch' }, 'חיפוש מילה'), inp),
    h('div.chips.filters', { role: 'group', 'aria-label': 'סינון' }, chip('all', 'הכול'), chip('new', 'חדשות'), chip('due', '🔁 לחזרה'), chip('hard', 'קשות'), chip('mast', 'בשליטה'), lists.map(l => chip(l, 'List ' + l))),
    h('h2.h3', 'מצבי לימוד'),
    h('div.modes.n' + modes.length, modes),
    h('details.hint', h('summary', 'איך הסינון משפיע?'), h('p.muted.small', (isEarly(S.profile.grade) ? 'כרטיסיות מתרגלות' : 'כרטיסיות והקלדה מתרגלות') + ' את המילים שבסינון. בלי סינון: מילים לחזרה, ואחריהן מילים חדשות לפי הסדר.')),
    noEn > 0 && h('p.robonote', num(`🤖 ל־${noEn} מתוך ${D.words.length} המילים ברשימה הזו עדיין אין הקלטה באנגלית – הן מוקראות בקול הדפדפן (מסומנות 🤖).`)),
    h('h2.h3', 'המילים'),
    listEl, nav('#/study'));
  draw();
}
// ---------- achievements / shop / profile / parent ----------
function achView() {
  const got = ACH.filter(a => S.ach[a[0]]).length;
  screen('achv', hud(), h('h1.h2.ptitle', 'הישגים ', h('bdi.num-ltr', { dir: 'ltr' }, `${got}/${ACH.length}`)),
    h('div.achgrid', ACH.map(([id, icon, name, desc]) => { const has = !!S.ach[id];
      return h('div.ach' + (has ? '.got' : '.locked'), { role: 'group', 'aria-label': `${say(name)} – ${has ? 'הושג' : 'עדיין נעול'}` },
        h('div.aicon', { 'aria-hidden': 'true' }, has ? icon : ic('lock')), h('b', say(name)), h('small', say(desc)), has && h('span.agot', ic('check'), ' הושג')); })), nav('#/ach'));
}
function shopView() {
  const buy = (price, fn) => { if (S.coins < price) { sfx('bad'); return toast(`חסרים ${price - S.coins} מטבעות`); } S.coins -= price; fn(); S.stats.buys++; sfx('coin'); save(true); checkAch(); shopView(); };
  const cos = S.cosmetics, calm = calmSkin();
  /** price button: aria-disabled (not disabled) when unaffordable, so the toast still explains why */
  const priceBtn = (price, fn, what) => h('button.btn.small.buy' + (S.coins < price ? '.short' : '.primary'), { ...(S.coins < price ? { 'aria-disabled': 'true' } : {}), 'aria-label': `קנייה: ${say(what)} – ${price} מטבעות`, onclick: () => buy(price, fn) }, 'קנייה · ', h('bdi', price), ' ', ic('coin'));
  const useBtn = (cur, fn, on = 'פעיל', off = 'הפעילו') => h('button.btn.small' + (cur ? '.ghost.current' : '.primary'), { ...(cur ? { 'aria-pressed': 'true', 'aria-disabled': 'true' } : {}), onclick: () => { if (!cur) fn(); } }, cur ? [ic('check'), ' ', on] : off);
  const row = (icon, name, desc, btn, extra) => h('div.item.irow', h('div.iicon' + (extra || ''), { 'aria-hidden': 'true' }, icon), h('div.itxt', h('b', name), desc && h('small', desc)), btn);
  screen('shopv', hud(), h('h1.h2.ptitle', 'חנות'), h('p.muted.center.wallet', 'יש לך ', h('bdi', S.coins), ' ', ic('coin'), ' מטבעות'),
    h('h2.h3', 'כוחות'),
    h('div.shopgrid.rows', POWERS.map(([id, icon, name, desc, price]) => row(icon, name, `${say(desc)} · יש: ${S.powers[id]}`, priceBtn(price, () => S.powers[id]++, name)))),
    h('h2.h3', calm ? 'מסגרות לדמות' : 'הילות'),
    h('div.shopgrid.rows', AURAS.map(([id, name, price]) => {
      const own = cos.ownedAuras.includes(id), cur = cos.aura === id;
      return row(S.profile.avatar, say(name), null, own ? useBtn(cur, () => { cos.aura = id; save(); sfx('tap'); shopView(); }) : priceBtn(price, () => { cos.ownedAuras.push(id); cos.aura = id; }, name), '.big.preview' + (id !== 'none' ? '.aura-' + id : ''));
    })),
    h('h2.h3', 'תארים'),
    h('div.shopgrid.rows', TITLES.map(([id, name, price]) => {
      const own = cos.ownedTitles.includes(id), cur = cos.title === id;
      return row('🏷️', say(name) || 'בלי תואר', null, own ? useBtn(cur, () => { cos.title = id; save(); sfx('tap'); shopView(); }) : price ? priceBtn(price, () => { cos.ownedTitles.push(id); cos.title = id; }, name) : null);
    })),
    h('h2.h3', 'דמויות'),
    h('div.shopgrid.av', SHOP_AV.map(([a, price]) => { const own = S.owned.includes(a), cur = S.profile.avatar === a;
      return h('div.item', h('div.iicon.big', { 'aria-hidden': 'true' }, a), own ? useBtn(cur, () => { S.profile.avatar = a; save(); sfx('tap'); shopView(); }, 'בשימוש', 'בחרו')
        : priceBtn(price, () => { S.owned.push(a); S.profile.avatar = a; }, 'דמות ' + a)); })),
    nav('#/shop'));
}
/** grade label + track name, the track only once when the grade label already names it (post-12) */
function trackLine(p, tr) { const gl = gradeLabel(p); return gl.includes(tr.name) ? [heMixed(gl)] : [gl, ' · ', heMixed(tr.name)]; }
function meView() {
  const tr = TRACKS[S.profile.track], sk = skin();
  const tg = (key, txt, after, inv) => h('label.toggle', h('input', { type: 'checkbox', role: 'switch', checked: inv ? S.settings[key] !== false : !!S.settings[key], onchange: e => { S.settings[key] = e.target.checked; save(); after?.(); } }), h('span', txt));
  const seg = (items, curV, pick, label) => h('div.row.seg', { role: 'group', 'aria-label': label }, items.map(([v, t]) => h('button.btn.small' + (curV === v ? '.primary' : '.ghost'), { 'aria-pressed': String(curV === v), onclick: () => pick(v) }, typeof t === 'string' ? num(t) : t)));
  const avs = [...new Set([...freeAv(S.profile), ...S.owned])];
  screen('mev', hud(), backupReminder(),
    h('div.mecard', h('div.bigav' + ((S.cosmetics?.aura && S.cosmetics.aura !== 'none') ? '.aura-' + S.cosmetics.aura : ''), { 'aria-hidden': 'true' }, S.profile.avatar),
      h('div.meid', h('h1.h2', S.profile.name + (S.cosmetics?.title ? ' · ' + say(S.cosmetics.title) : '')), h('p.muted', ...trackLine(S.profile, tr))),
      h('button.btn.small.ghost', { onclick: async () => { const v = await askText('כינוי חדש', S.profile.name); if (v && v.trim()) { S.profile.name = v.replace(/[<>]/g, '').trim().slice(0, 14); save(); meView(); } } }, '✏️ שינוי כינוי')),
    h('section.mesec', h('h2.h3', { id: 'avh' }, 'דמות'), h('div.avgrid.small', { role: 'group', 'aria-labelledby': 'avh' }, avs.map(a => { const on = a === S.profile.avatar;
      return h('button.avpick' + (on ? '.on' : ''), { 'aria-label': 'דמות ' + a, 'aria-pressed': String(on), onclick: () => { S.profile.avatar = a; save(); sfx('tap'); meView(); } }, a, on && h('span.avck', ic('check'))); }))),
    h('section.mesec', h('h2.h3', 'יעד יומי'), seg([[100, 'רגוע · 100 XP'], [150, 'רגיל · 150 XP'], [300, 'אלופים · 300 XP']], S.settings.goal, v => { S.settings.goal = v; save(); meView(); }, 'יעד יומי')),
    h('section.mesec', h('h2.h3', 'הגדרות'),
      h('h3.h4', 'שמע'), tg('sfx', '🎵 צלילי משחק'), tg('voice', '🗣️ הקראת מילים'),
      h('h3.h4', 'תצוגה'), tg('big', '🔠 טקסט גדול', applyBig), tg('juice', '✨ אנימציות ואפקטים', applyCalm, true),
      sk === 'adult' && [h('p.flabel', { id: 'schl' }, 'מצב צבע'), seg([['auto', 'לפי המכשיר'], ['light', 'בהיר'], ['dark', 'כהה']], S.settings.scheme || 'auto', v => { S.settings.scheme = v; save(); applyTheme(); meView(); }, 'מצב צבע')]),
    h('section.mesec', h('h2.h3', 'כיתה ורשימה'), gradePicker(S.profile.grade, g => setGrade(g, validLevel(g, S.profile.level)), true),
      levelsFor(S.profile.grade).length > 0 && seg(levelsFor(S.profile.grade).map(lv => [lv, LEVELS[lv]]), validLevel(S.profile.grade, S.profile.level), lv => setGrade(S.profile.grade, lv), 'רמה'),
      h('p.muted.small', 'רשימות: ', gradeTracks(S.profile.grade, S.profile.level).map((k, j) => [j ? ' + ' : '', en(TRACKS[k].band)]), ' · ההתקדמות בכל רשימה נשמרת בנפרד')),
    h('section.mesec', h('h2.h3', 'שחקנים במכשיר'),
      h('div.row', profiles().map(p => h('button.btn.small' + (p.id === curProfileId() ? '.primary' : '.ghost'), { ...(p.id === curProfileId() ? { 'aria-current': 'true' } : {}), onclick: () => { if (p.id !== curProfileId()) { switchProfile(p.id); applyTheme(); applyBig(); applyCalm(); go('#/map'); route(); } } }, `${p.avatar} ${p.name}`)),
        h('button.btn.small.ghost', { onclick: () => { leaveProfile(); applyTheme(); if (location.hash === '#/new') route(); else location.hash = '#/new'; } }, '➕ חדש/ה'))),
    h('section.mesec', h('h2.h3', 'עוד'),
      h('button.btn.ghost.wide', { onclick: offlineAll }, '📥 הורדת כל ההקלטות של הרשימה לשימוש בלי אינטרנט'),
      h('button.btn.ghost.wide', { onclick: () => go('#/parent') }, '📊 אזור הורים ומורים'),
      h('details.about', h('summary', 'ℹ️ על האפליקציה ומקורות'), h('div', { html: ABOUT }), coverage())),
    nav('#/me'));
}
async function setGrade(grade, lv) {
  const ts = gradeTracks(grade, lv);
  lv = validLevel(grade, lv);
  if (+grade === +S.profile.grade && lv === validLevel(S.profile.grade, S.profile.level)) return;
  if (!(await ask(`לעבור ל${gname(grade)}${lv !== undefined ? ' · ' + LEVELS[lv] : ''}? ההתקדמות בכל רשימה נשמרת.`, { ok: 'מעבר', cancel: 'ביטול' }))) return;
  S.profile.grade = grade; S.profile.level = lv;
  if (!ts.includes(S.profile.track)) S.profile.track = ts[0];
  save(true); applyTheme(); await loadTrack(S.profile.track); go('#/map');
}
const SRC = 'https://meyda.education.gov.il/files/Mazkirut_Pedagogit/English/CurriculumFilesAugust21/';
const ABOUT = `<p><b>רשימות המילים</b> – רשמיות, מהרשימות הלקסיקליות של משרד החינוך (English Curriculum 2020): <a href="${SRC}LexicalBand1.pdf" target="_blank" rel="noopener" lang="en">Band I (+ Pre-Band I)</a>, <a href="${SRC}LexicalBand2.xlsx" target="_blank" rel="noopener" lang="en">Band II</a>, <a href="${SRC}LexicalBand3.pdf" target="_blank" rel="noopener" lang="en">Band III</a>. סימון List A–D ב־Band III Core I לפי פרסום המזכירות הפדגוגית.</p>
<p><b>התאמה לכיתות</b> – לפי טבלאות 4–5 בתוכנית הלימודים (<a href="https://education.biu.ac.il/sites/education/files/shared/curriculum2020Elementary.pdf" target="_blank" rel="noopener" lang="en">English Curriculum 2020</a>):</p>
<ul><li>ד׳: Pre-Band I (ג׳ / תחילת ד׳) ← Band I Core I (ד׳ – אמצע ה׳)</li><li>ה׳: Band I Core I / Core II (המעבר באמצע השנה)</li><li>ו׳: Band I Core II (אמצע ה׳ – סוף ו׳)</li>
<li>ז׳: Band II Core I · ח׳: Core I / Core II (המעבר באמצע השנה) · ט׳: Band II Core II</li>
<li>י׳–י״ב: 3 יח״ל = Band II (טבלה 5: "7-9, Bagrut 3 points") · 4 יח״ל = Band III Core I · 5 יח״ל = Band III Core I + II</li>
<li>ג׳: Pre-Band I (רשמי, שלב Pre-Basic User / Pre-A1) + אותיות וצלילים (נגזר)</li></ul>
<p><b>רמות נוספות (נגזר, לא של משרד החינוך)</b> – פירוט ב־<a href="https://github.com/dudidd-wq/english-quest/blob/main/LEVELS.md" target="_blank" rel="noopener">LEVELS.md</a>:</p>
<ul><li>א׳–ב׳ (התחלה מוקדמת, רשות – תוכנית הלימודים מתחילה בכיתה ג׳): 36 מילים בתמונות מתוך Pre-Band I + 26 אותיות עם מילה לדוגמה; משחקי האזנה ותמונות בלי קריאה.</li>
<li>אחרי י״ב (נגזר): <span lang="en">New Academic Word List (NAWL 1.2)</span> – Browne, Culligan &amp; Phillips, <a href="https://www.newgeneralservicelist.com/new-academic-word-list" target="_blank" rel="noopener" lang="en">newgeneralservicelist.com</a>, רישיון <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener" lang="en">CC BY-SA 4.0</a>.</li>
<li><span lang="en">New Computer Science Academic Word List (NCSAWL)</span> – Uba, Irudayasamy &amp; Hankins (2023), <a href="https://doi.org/10.5430/wjel.v13n5p319" target="_blank" rel="noopener" lang="en">doi:10.5430/wjel.v13n5p319</a>, רישיון <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener" lang="en">CC BY 4.0</a>.</li>
<li>רמות C1 ו־C2: <span lang="en">Octanove Vocabulary Profile (C1/C2) – © Octanove Labs</span>, <a href="https://github.com/openlanguageprofiles/olp-en-cefrj" target="_blank" rel="noopener" lang="en">github.com/openlanguageprofiles/olp-en-cefrj</a>, רישיון <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener" lang="en">CC BY-SA 4.0</a>.</li>
<li><b>שינויים שעשינו:</b> בחרנו תת־רשימה (NAWL בלי תחיליות; NCSAWL: 433 מתוך 444 – הורדנו שמות מותגים ושני פריטים לא ברורים ואיחדנו זוגות שם עצם/פועל; הרשימה המלאה ב־SOURCES.md; C1/C2 לפי כלל שמתועד ב־LEVELS.md), הוספנו תרגום לעברית, משפטים, הקלטות וחלוקה לשלבים. הנתונים הנגזרים של acad, c1 ו־c2 מופצים ברישיון CC BY-SA 4.0, ושל tech ברישיון CC BY 4.0 – ראו <a href="https://github.com/dudidd-wq/english-quest/blob/main/LICENSE-DATA.md" target="_blank" rel="noopener">LICENSE-DATA.md</a>. השימוש ברשימות אינו מרמז על תמיכה של המחברים.</li></ul>
<p><b>מה נקבע על ידינו (נגזר, לא רשמי):</b> החלוקה לשלבים של כ־12 מילים והסדר שלהם; בכיתות ה׳ ו־ח׳ – הלומד בוחר מתי לעבור לרשימה השנייה; המשפטים, קטעי הקריאה והשיחות נכתבו במיוחד לתרגול ואינם טקסטים רשמיים; האימוג׳י והתרגום לעברית הותאמו לגיל.</p>
<p><b>הקלטות:</b> קולות מלאכותיים (ElevenLabs – Matilda באנגלית, Tomer בעברית; כמה מילים קצרות שהיו קשות לשמיעה הוקלטו בקולות Alice, Bella או Sarah) לכל המילים בכל הכיתות. ההקלטות נשמרות במכשיר בהדרגה, לפי הרשימה שבה משחקים; אפשר להוריד רשימה שלמה מראש בלשונית "אני". אם הקלטה לא נטענת, המילה מוקראת בקול הדפדפן ומסומנת 🤖.</p>
<p><b>🔒 פרטיות:</b> שום מידע לא יוצא מהמכשיר – אין שרת, אין חשבון ואין מעקב. ההתקדמות נשמרת בדפדפן (localStorage + עותק ב־IndexedDB), והגיבוי (קובץ, קוד או שמירה אוטומטית לקובץ) נשאר אצלכם; הוא נשלח לאן שהוא רק אם אתם בוחרים לשתף אותו בעצמכם. מקורות מלאים: <a href="https://github.com/dudidd-wq/english-quest/blob/main/SOURCES.md" target="_blank" rel="noopener">SOURCES.md</a>.</p>`;
function coverage() {
  const ae = D.words.filter(w => hasClip(w, 'en')).length, ah = D.words.filter(w => hasClip(w, 'he')).length;
  return h('p.small.muted', `ברשימה הנוכחית (${TRACKS[S.profile.track].band}): ${D.words.length} מילים · הקלטה באנגלית ${ae} · בעברית ${ah}${ae < D.words.length || ah < D.words.length ? ' · השאר 🤖 קול דפדפן' : ' ✅'}`);
}
async function offlineAll() {
  const urls = D.words.flatMap(w => [audioUrl(w, 'en'), audioUrl(w, 'he')]).filter(Boolean);
  if (!urls.length) return toast('🤖 לרשימה הזו אין הקלטות – קול הדפדפן עובד גם בלי אינטרנט', 3000);
  let done = 0; toast('מוריד… 0%', 60000);
  const worker = async () => { while (urls.length) { const u = urls.pop(); try { await fetch(u); } catch {} done++; if (done % 50 === 0) toast(`מוריד… ${Math.round(done / (done + urls.length) * 100)}%`, 60000); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  toast('✅ כל ההקלטות זמינות גם בלי אינטרנט', 3000);
}
function parentGate() {
  const a = 3 + Math.floor(Math.random() * 7), b = 4 + Math.floor(Math.random() * 6);
  const inp = h('input.name', { inputmode: 'numeric', 'aria-label': 'תשובה' });
  const ok = () => { if (+inp.value === a * b) { sessionStorage.eqParent = 1; lastScreen = ''; parentView(); } else { toast('לא נכון 🙂'); inp.value = ''; } };
  inp.addEventListener('keydown', e => e.key === 'Enter' && ok());
  screen('parentv', h('div.shead.plain', h('button.icon-btn', { 'aria-label': 'חזרה', onclick: () => go('#/me') }, ic('back')), h('h1.h2', 'אזור הורים ומורים')),
    h('div.gatebox', h('p', { id: 'gateq' }, 'כדי להיכנס, פתרו את התרגיל:'), h('div.big', { dir: 'ltr' }, `${a} × ${b} = ?`), inp, h('button.btn.primary', { onclick: ok }, 'כניסה')));
  inp.setAttribute('aria-describedby', 'gateq');
}
function parentView() {
  if (!sessionStorage.eqParent) return parentGate();
  const t = T(), words = Object.entries(t.words), seen = words.length, mast = words.filter(([, r]) => isMastered(r)).length;
  const ans = words.reduce((s, [, r]) => s + r.ok + r.bad, 0), okc = words.reduce((s, [, r]) => s + r.ok, 0);
  const cleared = D.stages.filter((_, i) => stageRec(i).cleared).length;
  const days = Array.from({ length: 14 }, (_, k) => dayNum() - 13 + k), mx = Math.max(50, ...days.map(d => S.days[d]?.xp || 0));
  const hard = words.filter(([, r]) => r.bad > 0).sort((a, b) => (b[1].bad - b[1].ok * .5) - (a[1].bad - a[1].ok * .5)).slice(0, 12).map(([n, r]) => [W(n), r]).filter(x => x[0]);
  const mins = Math.round(t.ms / 60000);
  const tr = TRACKS[S.profile.track];
  const ps = profiles();
  const active7 = Array.from({ length: 7 }, (_, k) => dayNum() - 6 + k).filter(d => (S.days[d]?.xp || 0) > 0).length;
  const xpWeek = Array.from({ length: 7 }, (_, k) => dayNum() - 6 + k).reduce((s0, d) => s0 + (S.days[d]?.xp || 0), 0);
  const kpi = (v, lbl, cls = '') => h('div' + cls, h('b', num(String(v))), h('small', lbl));
  const anyAct = days.some(d => (S.days[d]?.xp || 0) > 0);
  const sk = skin();
  screen('parentv', h('div.shead.plain', h('button.icon-btn', { 'aria-label': 'חזרה', onclick: () => go('#/me') }, ic('back')), h('h1.h2', 'אזור הורים ומורים')),
    ps.length > 1 && h('div.row', { role: 'group', 'aria-label': 'בחירת שחקן' }, ps.map(p => h('button.btn.small' + (p.id === curProfileId() ? '.primary' : '.ghost'), { ...(p.id === curProfileId() ? { 'aria-current': 'true' } : {}), onclick: async () => { if (p.id !== curProfileId()) { switchProfile(p.id); applyTheme(); await loadTrack(S.profile.track); parentView(); } } }, `${p.avatar} ${p.name} · ${gradeLabel(p)} · `, h('bdi', `${p.xp || 0} XP`)))),
    h('p.muted', `${S.profile.avatar} ${S.profile.name} · `, ...trackLine(S.profile, tr), ' (', en(tr.band), ')'),
    trackToggle(),
    h('div.kpis',
      h('div.klead', kpi(mast, 'מילים בשליטה'), kpi(dueWords().length, 'ממתינות לחזרה'), kpi(`${active7}/7`, 'ימים פעילים ב־7 האחרונים')),
      h('div.ksec',
        kpi(`${cleared}/${D.stages.length}`, 'שלבים הושלמו'),
        kpi(`${seen}/${D.words.length}`, 'מילים שנלמדו'),
        kpi(ans ? Math.round(okc / ans * 100) + '%' : '—', 'דיוק בתשובות'),
        kpi(mins, 'דקות משחק'),
        kpi(`${streakNow()}/${S.streak.best}`, 'רצף ימים (נוכחי/שיא)'),
        kpi(`${xpWeek} XP`, 'XP השבוע'))),
    h('p.muted.small', '"בשליטה" = מילה שנענתה נכון כמה פעמים לאורך כמה ימים.'),
    h('h2.h3', { id: 'charth' }, 'פעילות ב־14 הימים האחרונים (XP)'),
    anyAct ? h('div.chartwrap', h('div.chaxis', { 'aria-hidden': 'true' }, h('span', '← מוקדם'), h('span', 'היום →')),
      h('div.chart', { dir: 'ltr', role: 'img', 'aria-labelledby': 'charth', 'aria-describedby': 'chartd' }, days.map((d, k) => h('div.barc', h('div.bar', { style: { height: ((S.days[d]?.xp || 0) / mx) * 100 + '%' }, title: `${fmtDay(d)}: ${S.days[d]?.xp || 0} XP` }), h('small', { 'aria-hidden': 'true' }, k % 2 === 1 ? fmtDay(d) : '')))),
      h('p.sr-only', { id: 'chartd' }, days.map(d => `${fmtDay(d)}: ${S.days[d]?.xp || 0}`).join(', ')))
      : h('p.muted.empty', 'עוד אין פעילות ב־14 הימים האחרונים.'),
    h('h2.h3', sk === 'kids' || sk === 'arcade' ? 'התקדמות לפי עולם' : 'התקדמות לפי פרק'),
    h('div.wprogs', Array.from({ length: D.worlds }, (_, wi) => { const from = wi * PER_WORLD, to = chapterEnd(wi), c = Array.from({ length: to - from }, (_, k) => stageRec(from + k).cleared).filter(Boolean).length; const M = chapterMeta(wi, sk);
      return h('div.wp', h('span', `${M.icon} ${M.name}`), h('div.pbar', { role: 'progressbar', 'aria-label': M.name, 'aria-valuemin': 0, 'aria-valuemax': to - from, 'aria-valuenow': c }, h('div', { style: { width: c / (to - from) * 100 + '%' } })), h('small', num(`${c}/${to - from}`))); })),
    h('h2.h3', 'המילים הקשות ביותר'),
    hard.length ? h('table.hard', h('thead', h('tr', h('th', { scope: 'col' }, 'מילה'), h('th', { scope: 'col' }, 'פירוש'), h('th', { scope: 'col', 'aria-label': 'נכון' }, '✓'), h('th', { scope: 'col', 'aria-label': 'שגוי' }, '✗'))), h('tbody', hard.map(([w, r]) => h('tr', h('td', en(w.en)), h('td', heMixed(w.he)), h('td', r.ok), h('td', r.bad))))) : h('p.muted', 'עוד אין טעויות 🙂'),
    backupSection(),
    h('div.row', h('button.btn.small.danger', { onclick: async () => { if (await ask(`למחוק את ${S.profile.name} ואת כל ההתקדמות שלו/ה? אי אפשר לבטל.`, { ok: 'מחיקה', cancel: 'ביטול', danger: true }) && await ask('בטוחים? אין דרך לשחזר בלי קובץ גיבוי.', { ok: 'כן, למחוק', cancel: 'ביטול', danger: true })) { resetAll(); await B.afterDelete(); location.hash = ''; location.reload(); } } }, '🗑️ מחיקת השחקן')));
}

// ---------- router ----------
let lastPlay = null;
async function route(replay) {
  notes = null; lastScreen = '';   // a real navigation always scrolls to top and focuses the heading
  document.querySelectorAll('.sheet,.modal').forEach(el => el._close ? el._close(false) : el.remove());
  document.querySelectorAll('.confetti,.banner').forEach(el => el.remove());
  banners.length = 0; app.inert = false;
  if (!S.profile) return onboarding(location.hash === '#/new' ? 0 : undefined);
  applyTheme();
  if (!gradeTracks(S.profile.grade, S.profile.level).includes(S.profile.track)) S.profile.track = gradeTracks(S.profile.grade, S.profile.level)[0];
  if (!D || D.track !== S.profile.track) await loadTrack(S.profile.track);
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] !== 'play' && p[0] !== 'review' && !(p[0] === 'study' && p[1])) { session?.kill(); session = null; }
  if (p[0] === 'study') { if (STUDY.has(p[1])) return playStudy(p[1], p[2]); return studyView(); }
  if (p[0] === 'stage' && D.stages[+p[1]]) return stageView(+p[1]);
  if (p[0] === 'play' && D.stages[+p[1]] && GAMES[p[2]] && (!STUDY.has(p[2]) || p[2] === 'forms')) return play(+p[1], p[2]);
  if (p[0] === 'review') return play(0, 'review');
  if (p[0] === 'ach') return achView();
  if (p[0] === 'shop') return shopView();
  if (p[0] === 'me') return meView();
  if (p[0] === 'parent') return parentView();
  return mapView();
}
addEventListener('hashchange', () => route());
document.addEventListener('keydown', e => {   // keyboard: 1-4 picks an answer on desktop
  if (!app.inert && /^[1-4]$/.test(e.key) && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { const b = document.querySelectorAll('.opts .opt:not([disabled])')[+e.key - 1]; b?.click(); }
});
B.init().then(r => { route(); if (r === 'restored') setTimeout(() => toast('🛟 ההתקדמות שוחזרה מהעותק השמור במכשיר', 3500), 300); else if (r === 'partial') restoreView(true); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

// ---------- backup & restore (local only) ----------
const agoHe = t => { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'היום' : d === 1 ? 'אתמול' : `לפני ${d} ימים`; };
const KIND_HE = { file: 'קובץ', code: 'קוד', auto: 'שמירה אוטומטית' };
function backupReminder() {
  const due = B.backupDue(); if (!due) return null;
  const box = h('div.backupnote', { role: 'note' },
    h('span', due.never ? '💾 להורים: עוד לא שמרתם גיבוי של ההתקדמות.' : `💾 להורים: הגיבוי האחרון נשמר ${agoHe(B.getMeta().lastBackup)}.`),
    h('button.btn.small.primary', { onclick: () => go('#/parent') }, 'לגיבוי'),
    h('button.btn.small.ghost', { onclick: () => { B.snoozeReminder(); box.remove(); } }, 'אחר כך'));
  return box;
}
let dlgN = 0;
/** accessible bottom sheet: role=dialog + aria-modal + labelled by its first heading, Escape closes, Tab is trapped,
 *  focus returns to the opener. Returns close(). (cls '.modal' for the centred variant) */
const dlgStack = [];
function sheet(...kids) { return dialog('div.sheet', 'div.sheetbox', kids); }
function dialog(wrapTag, boxTag, kids, onClose) {
  const opener = document.activeElement, id = 'dlg' + (++dlgN);
  const box = h(boxTag, ...kids), hd = box.querySelector('h2, h3'); if (hd) hd.id = id;
  const wrap = h(wrapTag, { role: 'dialog', 'aria-modal': 'true', ...(hd ? { 'aria-labelledby': id } : { 'aria-label': 'חלון' }), onclick: e => e.target === wrap && close(false) }, box);
  let closed = false;
  const close = (v) => { if (closed) return; closed = true; wrap.remove(); document.removeEventListener('keydown', key, true); dlgStack.splice(dlgStack.indexOf(wrap), 1); app.inert = dlgStack.length > 0; try { opener?.focus?.({ preventScroll: true }); } catch {} onClose?.(v); };
  const key = e => {
    if (dlgStack[dlgStack.length - 1] !== wrap) return;   // only the top-most dialog handles keys
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); return; }
    if (e.key !== 'Tab') return;
    const f = [...wrap.querySelectorAll('button:not([disabled]), [href], input:not([type=hidden]), textarea, select, summary, [tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null || x === document.activeElement);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };
  document.addEventListener('keydown', key, true); wrap._close = close; dlgStack.push(wrap);
  document.body.append(wrap); app.inert = true;
  (wrap.querySelector('[autofocus]') || wrap.querySelector('input, textarea') || wrap.querySelector('button'))?.focus();
  return close;
}
/** promise-based replacement for confirm(): resolves true only on the confirm button ([data-ok]) */
function ask(text, { ok = 'אישור', cancel = 'ביטול', danger = false, title } = {}) {
  return new Promise(res => {
    let close;
    const yes = h('button.btn.wide' + (danger ? '.danger' : '.primary'), { 'data-ok': '', onclick: () => { close(true); } }, ok);
    const no = h('button.btn.ghost.wide', { 'data-cancel': '', onclick: () => close(false) }, cancel);
    close = dialog('div.sheet.ask', 'div.sheetbox', [h('h3', title || text), title && h('p', text), h('div.sheetbtns', yes, no)], v => res(!!v));
    no.focus();
  });
}
/** promise-based replacement for prompt() */
function askText(label, value = '', { ok = 'שמירה', max = 14 } = {}) {
  return new Promise(res => {
    let close;
    const inp = h('input.name', { id: 'askin', value, maxlength: max, 'aria-label': label });
    const send = () => close(inp.value);
    inp.addEventListener('keydown', e => e.key === 'Enter' && send());
    close = dialog('div.sheet.ask', 'div.sheetbox', [h('h3', label), inp, h('div.sheetbtns', h('button.btn.primary.wide', { 'data-ok': '', onclick: send }, ok), h('button.btn.ghost.wide', { 'data-cancel': '', onclick: () => close(false) }, 'ביטול'))], v => res(typeof v === 'string' ? v : null));
    inp.select();
  });
}
function previewRestore(b) {
  const has = profiles().length > 0;
  const done = async mode => { close(); await B.applyBackup(b, mode); applyTheme(); applyBig(); toast('✅ ההתקדמות שוחזרה', 2600); location.hash = S.profile ? '#/map' : ''; route(); };
  const close = sheet(h('h3', '🛟 שחזור מגיבוי'),
    b.savedAt && h('p.muted.small', `הגיבוי נשמר ב־${new Date(b.savedAt).toLocaleDateString('he-IL')}`),
    h('ul.preview', b.profiles.map(p => h('li', `${p.state.profile.avatar} ${p.state.profile.name} · ${gradeLabel(p.state.profile)} · ${p.state.xp || 0} XP`))),
    has ? [h('button.btn.primary.wide', { onclick: () => done('replace') }, 'החלפת כל השחקנים במכשיר בגיבוי'),
      h('button.btn.ghost.wide', { onclick: () => done('merge') }, 'הוספה לשחקנים הקיימים (מיזוג)'),
      h('p.muted.small', 'במיזוג: שחקן שקיים גם במכשיר וגם בגיבוי – נשמרת הגרסה המתקדמת יותר.')]
      : h('button.btn.primary.wide', { onclick: () => done('replace') }, 'שחזור'),
    h('button.btn.ghost.wide', { onclick: () => close() }, 'ביטול'));
}
function restoreControls() {
  const file = h('input.restore-file', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: async e => {
    try { previewRestore(await B.readFile(e.target.files[0])); } catch (er) { toast('⚠️ ' + (er.message || 'הקובץ לא תקין'), 3500); } e.target.value = ''; } });
  const ta = h('textarea.codein', { rows: 3, dir: 'ltr', placeholder: 'EQ2-…', 'aria-label': 'קוד גיבוי', spellcheck: 'false' });
  return [h('button.btn.wide.restore-file-btn', { onclick: () => file.click() }, '📂 שחזור מקובץ גיבוי'), file,
    h('details.codebox', h('summary', '⌨️ שחזור מקוד גיבוי'), ta,
      h('button.btn.small.primary.restore-code-btn', { onclick: async () => { try { previewRestore(await B.readCode(ta.value)); } catch (er) { toast('⚠️ ' + (er.message || 'הקוד לא תקין'), 3500); } } }, 'שחזור מהקוד'))];
}
function restoreView(partial = false) {
  lastScreen = '';
  screen('onb', h('div.splash',
    h('div.logo-emoji', '🛟'), h('h2', 'שחזור התקדמות'),
    partial ? h('p.lead', 'נראה שחלק מהנתונים במכשיר נמחקו (למשל אחרי ניקוי הדפדפן). אם שמרתם גיבוי – אפשר לשחזר אותו כאן.')
      : h('p.muted', 'בחרו את קובץ הגיבוי ', en('english-quest-backup-….json'), ' או הדביקו את קוד הגיבוי.'),
    ...restoreControls(),
    h('p.muted.small', '🔒 השחזור נעשה כולו במכשיר – שום דבר לא נשלח לשרת.'),
    h('button.btn.ghost.wide', { onclick: () => { location.hash = S.profile ? '#/map' : ''; S.profile ? route() : onboarding(); } }, partial ? 'המשך בלי לשחזר' : [ic('back'), ' חזרה'])));
}
function backupSection() {
  const m = B.getMeta(), box = h('div.backup');
  const status = h('p.small', m.lastBackup ? `גיבוי אחרון: ${agoHe(m.lastBackup)} (${KIND_HE[m.lastKind] || ''})` : 'עוד לא נשמר גיבוי.');
  const codeOut = h('div.codeout');
  const auto = h('div.autofile');
  const drawAuto = () => {
    if (!B.autoFileSupported()) return put(auto, null);
    const st = B.autoFileState();
    put(auto, h('p.small', '💾 שמירה אוטומטית לקובץ במחשב: ', h('b', st.state === 'on' ? `פעילה (${st.name})` : st.state === 'off' ? 'כבויה' : 'צריך לאשר שוב גישה לקובץ')),
      st.state === 'off' ? h('button.btn.small.ghost.autofile-on', { onclick: async () => { try { await B.enableAutoFile(); toast('✅ ההתקדמות תישמר אוטומטית לקובץ'); } catch (e) { if (e?.name !== 'AbortError') toast('⚠️ לא הצלחנו לפתוח קובץ'); } drawAuto(); } }, 'הפעלה – בחירת קובץ')
        : [st.state !== 'on' && h('button.btn.small.primary', { onclick: async () => { await B.resumeAutoFile(); drawAuto(); } }, '🔓 אישור גישה מחדש'),
          h('button.btn.small.ghost', { onclick: async () => { await B.disableAutoFile(); drawAuto(); } }, 'כיבוי')]);
  };
  const stor = h('p.small.muted');
  B.storageStatus().then(x => put(stor, `🛡️ עותק נוסף ב־IndexedDB: ${x.mirror ? 'קיים ✓' : 'עדיין לא'} · אחסון קבוע בדפדפן: ${x.persisted ? 'אושר ✓' : 'לא אושר (הדפדפן עלול למחוק נתונים כשחסר מקום)'}`));
  const undo = h('span');
  B.canUndo().then(ok => ok && put(undo, h('button.btn.small.ghost', { onclick: async () => { if (await ask('לבטל את השחזור האחרון ולחזור למצב שלפניו?', { ok: 'ביטול השחזור', cancel: 'השארה' }) && await B.undoRestore()) { toast('↩️ בוטל'); location.reload(); } } }, '↩️ ביטול השחזור האחרון')));
  put(box, h('h3', '💾 גיבוי ושחזור'),
    h('p.small', `הגיבוי כולל את כל השחקנים במכשיר (${profiles().length}), את ההתקדמות ואת לוח החזרות. כדאי לגבות פעם בכמה ימים – ניקוי הדפדפן או החלפת מכשיר מוחקים את הנתונים.`),
    status,
    h('div.row', h('button.btn.small.primary.export-file', { onclick: async () => { const r = await B.exportFile(); if (r !== 'cancelled') { toast(r === 'shared' ? '✅ הגיבוי נשלח לאן שבחרתם' : '✅ קובץ הגיבוי ירד למכשיר'); backupRefresh(); } } }, '📤 שמירת קובץ גיבוי'),
      h('button.btn.small.ghost.make-code', { onclick: async () => { const c = await B.makeCode(); const ta = h('textarea.codeout-ta', { rows: 3, dir: 'ltr', readonly: true, 'aria-label': 'קוד הגיבוי' }); ta.value = c;
        put(codeOut, h('p.small', `קוד הגיבוי (${c.length} תווים) – שמרו אותו בפתקים או שלחו לעצמכם:`), ta,
          h('button.btn.small.ghost', { onclick: async () => { try { await navigator.clipboard.writeText(c); toast('📋 הועתק'); } catch { ta.select(); toast('סמנו והעתיקו'); } } }, '📋 העתקה')); backupRefresh(false); } }, '🔑 קוד גיבוי')),
    codeOut, auto, h('h4', 'שחזור'), ...restoreControls(), undo, stor,
    h('p.small.muted', '🔒 שום מידע לא נשלח לשרת: הקובץ והקוד נוצרים במכשיר ונשארים אצלכם.'));
  drawAuto();
  function backupRefresh() { const mm = B.getMeta(); put(status, mm.lastBackup ? `גיבוי אחרון: ${agoHe(mm.lastBackup)} (${KIND_HE[mm.lastKind] || ''})` : 'עוד לא נשמר גיבוי.'); }
  return [backupReminderParent(), box];
}
function backupReminderParent() { const due = B.backupDue(); return due ? h('div.backupnote', h('span', due.never ? '💾 עוד לא שמרתם גיבוי – זה לוקח 5 שניות.' : `💾 עברו ${due.days} ימים מהגיבוי האחרון.`)) : null; }
