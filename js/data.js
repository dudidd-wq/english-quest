// Word data per track (built by tools/build_all.py from the official MoE Lexical Bands, Curriculum 2020).
import { shuffle, overlaps, posCat } from './util.js';
/** One track = one official core list. */
export const TRACKS = {
  pre1: { name: 'מילים ראשונות', band: 'Pre-Band I', when: "כיתה ג׳ / תחילת ד׳", emoji: '🌱', file: 'LexicalBand1.xlsx' },
  b1c1: { name: 'Band I – חלק 1', band: 'Band I · Core I', when: "ד׳ – אמצע ה׳", emoji: '🐣', file: 'LexicalBand1.xlsx' },
  b1c2: { name: 'Band I – חלק 2', band: 'Band I · Core II', when: "אמצע ה׳ – סוף ו׳", emoji: '🦋', file: 'LexicalBand1.xlsx' },
  g7:   { name: 'Band II – חלק 1', band: 'Band II · Core I', when: "ז׳ – אמצע ח׳", emoji: '🚀', file: 'LexicalBand2.xlsx' },
  g9:   { name: 'Band II – חלק 2', band: 'Band II · Core II', when: "אמצע ח׳ – סוף ט׳", emoji: '🛸', file: 'LexicalBand2.xlsx' },
  b3c1: { name: 'Band III – Core I', band: 'Band III · Core I', when: "י׳–י״ב · 4 ו־5 יח״ל", emoji: '🎓', file: 'LexicalBand3.xlsx' },
  b3c2: { name: 'Band III – Core II', band: 'Band III · Core II', when: "י׳–י״ב · 5 יח״ל", emoji: '🏛️', file: 'LexicalBand3.xlsx' },
  // derived (not official MoE lists) – see LEVELS.md / SOURCES.md
  early:{ name: 'מילים בתמונות', band: 'תמונות ומילים', when: "א׳–ב׳ · התחלה מוקדמת (רשות)", emoji: '🧸', derived: 'תת־רשימה של Pre-Band I (הבחירה שלנו)' },
  abc:  { name: 'אותיות וצלילים', band: 'ABC', when: "א׳–ג׳", emoji: '🔤', derived: 'נכתב לאפליקציה', letters: true },
  acad: { name: 'אקדמי / פסיכומטרי', band: 'Academic (NAWL)', when: "אחרי י״ב", emoji: '🎓', derived: 'NAWL 1.2 · CC BY-SA 4.0' },
  tech: { name: 'אנגלית טכנולוגית', band: 'Tech (NCSAWL)', when: "אחרי י״ב", emoji: '💻', derived: 'NCSAWL · CC BY 4.0' },
  c1:   { name: 'מתקדמים (C1)', band: 'Advanced (C1)', when: "אחרי י״ב", emoji: '🔷', derived: 'Octanove C1 · CC BY-SA 4.0' },
  c2:   { name: 'קרוב לשפת אם', band: 'Near-native (C2)', when: "אחרי י״ב", emoji: '💎', derived: 'Octanove C2 · CC BY-SA 4.0' },
};
/** Grade → lists, per English Curriculum 2020 Tables 4–5 (see SOURCES.md). */
export const GRADES = { 1: "א׳", 2: "ב׳", 3: "ג׳", 4: "ד׳", 5: "ה׳", 6: "ו׳", 7: "ז׳", 8: "ח׳", 9: "ט׳", 10: "י׳", 11: "י״א", 12: "י״ב", 13: "אחרי י״ב" };
export const GRADE_GROUPS = [['יסודי · א׳–ב׳ התחלה מוקדמת (רשות)', [1, 2, 3, 4, 5, 6]], ['חטיבת ביניים', [7, 8, 9]], ['תיכון', [10, 11, 12]], ['אחרי התיכון', [13]]];
export const LEVELS = { 3: '3 יח״ל', 4: '4 יח״ל', 5: '5 יח״ל', acad: 'אקדמי / פסיכומטרי', tech: 'אנגלית טכנולוגית', c1: 'מתקדמים (C1)', c2: 'קרוב לשפת אם' };
export const ADV = ['acad', 'tech', 'c1', 'c2'];
export const levelsFor = grade => +grade === 13 ? ADV : +grade >= 10 ? [3, 4, 5] : [];
export const defaultLevel = grade => +grade === 13 ? 'acad' : +grade >= 10 ? 4 : undefined;
export const validLevel = (grade, lv) => levelsFor(grade).includes(lv) ? lv : defaultLevel(grade);
export const isEarly = grade => +grade <= 2;
export function gradeTracks(grade, level = defaultLevel(grade)) {
  grade = +grade;
  if (grade === 13) { const lv = ADV.includes(level) ? level : 'acad'; return [lv, ...ADV.filter(x => x !== lv)]; }
  if (grade <= 2) return ['early', 'abc'];
  if (grade === 3) return ['pre1', 'abc'];
  if (grade === 4) return ['pre1', 'b1c1'];
  if (grade === 5) return ['b1c1', 'b1c2'];
  if (grade === 6) return ['b1c2'];
  if (grade === 7) return ['g7'];
  if (grade === 8) return ['g7', 'g9'];
  if (grade === 9) return ['g9'];
  return +level === 3 ? ['g7', 'g9'] : +level === 5 ? ['b3c1', 'b3c2'] : ['b3c1'];
}
export const themeOf = grade => +grade <= 6 ? 'kids' : +grade <= 9 ? 'arcade' : 'bagrut';   // GAMEPLAY (pace, games, missions) – unchanged
/** VISUAL skin only (eq-4.0): never used for gameplay decisions. Grade 13 (post-12) gets its own adult look. */
export const skinOf = p => { const g = +(p?.grade || 7); return g <= 6 ? 'kids' : g <= 9 ? 'arcade' : g <= 12 ? 'bagrut' : 'adult'; };
/** tone table (PLAN §4.16): one place for age-dependent wording; {n} chapter number, {name} boss/world name */
const TONE = {
  nick:       { kids: 'נינג׳ה_המילים', arcade: 'נינג׳ה_המילים', bagrut: 'השם שלך', adult: 'השם שלך' },
  bossBtn:    { kids: '⚔️ לבוס!', arcade: '⚔️ לבוס!', bagrut: 'בוחן פרק', adult: 'אתגר הפרק' },
  bossGo:     { kids: '⚔️ לקרב!', arcade: '⚔️ לקרב!', bagrut: 'התחלת הבוחן', adult: 'התחלת האתגר' },
  bossCard:   { kids: 'קרב בוס: {name}', arcade: 'קרב בוס: {name}', bagrut: 'בוחן פרק {n}', adult: 'אתגר הפרק · {name}' },
  bossWaits:  { kids: 'הבוס מחכה: {name}', arcade: 'הבוס מחכה: {name}', bagrut: 'בוחן פרק {n} פתוח', adult: 'אתגר הפרק פתוח' },
  bossSep:    { kids: '⚔️ הבוס', arcade: '⚔️ הבוס', bagrut: 'בוחן', adult: 'אתגר הפרק' },
  bossLocked: { kids: 'שחקו עוד {k} כדי לפתוח את הבוס', arcade: 'שחקו עוד {k} כדי לפתוח את הבוס', bagrut: 'עוד {k} כדי לפתוח את הבוחן', adult: 'עוד {k} כדי לפתוח את האתגר' },
  bossStart:  { kids: '⚔️ הבוס תוקף!', arcade: '⚔️ הבוס תוקף!', bagrut: 'בוחן פרק {n} מתחיל', adult: 'אתגר הפרק מתחיל' },
  bossWin:    { kids: 'ניצחתם את {name}!', arcade: 'ניצחתם את {name}!', bagrut: 'הבוחן הושלם', adult: 'האתגר הושלם · {name}' },
  worldWin:   { kids: '🏆 כבשתם את {name}!', arcade: '🏆 כבשתם את {name}!', bagrut: 'פרק {n} הושלם', adult: 'הפרק הושלם · {name}' },
  bossLose:   { kids: 'אוי! הבוס ניצח הפעם', arcade: 'אוי! הבוס ניצח הפעם', bagrut: 'הבוחן לא עבר הפעם', adult: 'האתגר לא עבר הפעם' },
  stageSub:   { kids: 'הכירו את המילים ואז יוצאים לקרב', arcade: 'הכירו את המילים ואז יוצאים לקרב', bagrut: 'הכירו את המילים ואז תרגלו', adult: 'הכירו את המילים ואז תרגלו' },
  bossSub:    { kids: '2–3 דקות של אקשן. מוכנים?', arcade: '2–3 דקות של אקשן. מוכנים?', bagrut: 'כ־3 דקות · שאלות מעורבות על מילות השלב', adult: 'כ־3 דקות · שאלות מעורבות על מילות השלב' },
  introBtn:   { kids: '🚀 בואו נכיר', arcade: '🚀 בואו נכיר', bagrut: 'התחילו היכרות', adult: 'התחילו היכרות' },
  perfect:    { kids: 'מושלם! 🤩', arcade: 'מושלם!', bagrut: 'מצוין · {ok}/{all}', adult: '{ok}/{all} נכונות' },
  good:       { kids: 'כל הכבוד! 😎', arcade: 'כל הכבוד!', bagrut: 'טוב מאוד · {ok}/{all}', adult: '{ok}/{all} נכונות' },
  okay:       { kids: 'יפה! עוד סיבוב? 💪', arcade: 'יפה! עוד סיבוב?', bagrut: '{ok}/{all} · כדאי סיבוב נוסף', adult: '{ok}/{all} נכונות · כדאי סיבוב נוסף' },
  bossTitle:  { kids: 'קרב בוס', arcade: 'קרב בוס', bagrut: 'בוחן פרק {n}', adult: 'אתגר הפרק' },
  bossDesc:   { kids: 'נצחו את הבוס כדי לעבור שלב!', arcade: 'נצחו את הבוס כדי לעבור שלב!', bagrut: 'שאלות מעורבות על מילות השלב', adult: 'שאלות מעורבות על מילות השלב' },
  lockedStage:{ kids: '🔒 נצחו את הבוס של השלב הקודם', arcade: '🔒 נצחו את הבוס של השלב הקודם', bagrut: '🔒 השלימו את הבוחן של השלב הקודם', adult: '🔒 השלימו את האתגר של השלב הקודם' },
  heartIn:    { kids: 'בקרב', arcade: 'בקרב', bagrut: 'בבוחן', adult: 'באתגר' },
  rival:      { kids: '👻 יריב מקומי: ', arcade: '👻 יריב מקומי: ', bagrut: 'השיא שלך', adult: 'השיא שלך' },
  lose:       { kids: 'לא נורא – כל טעות מלמדת. נסו שוב מיד!', arcade: 'לא נורא – כל טעות מלמדת. נסו שוב מיד!', bagrut: 'המילים שפספסת נכנסו לחזרה. אפשר לנסות שוב מיד.', adult: 'המילים שפספסת נכנסו לחזרה. אפשר לנסות שוב מיד.' },
};
/** fixed game strings (achievements, daily challenge, shop) re-worded for the calm skins: no "בוס" for bagrut/adult */
const CALM = {
  'נצחו בוס אחד': ['השלימו בוחן אחד', 'השלימו אתגר פרק אחד'],
  'לב רביעי בקרב בוס': ['ניסיון רביעי בבוחן', 'ניסיון רביעי באתגר הפרק'],
  'מלך הבוסים': ['אלוף הבחנים', 'אלוף האתגרים'],
  'מנצחי בוסים': ['בוחן ראשון', 'אתגר ראשון'],
  'צייד בוסים': ['10 בחנים', '10 אתגרים'],
  'נצחו 10 בוסים': ['השלימו 10 בחנים', 'השלימו 10 אתגרי פרק'],
  'נצחו בוס בלי לאבד לב': ['השלימו בוחן בלי לאבד לב', 'השלימו אתגר פרק בלי לאבד לב'],
  'ניצחתם את הצל!': ['שיא אישי חדש!', 'שיא אישי חדש!'],
  'הגיעו לקומבו ×8': ['רצף של 8 תשובות נכונות', 'רצף של 8 תשובות נכונות'],
  'קומבו של 10 תשובות': ['10 תשובות נכונות ברצף', '10 תשובות נכונות ברצף'],
  'קומבו של 25 תשובות': ['25 תשובות נכונות ברצף', '25 תשובות נכונות ברצף'],
  'בלי הילה': ['בלי מסגרת', 'בלי מסגרת'], 'הילה ציאן': ['מסגרת ציאן', 'מסגרת ציאן'], 'הילה מג׳נטה': ['מסגרת מג׳נטה', 'מסגרת מג׳נטה'],
  'הילה ליים': ['מסגרת ליים', 'מסגרת ליים'], 'הילה זהב': ['מסגרת זהב', 'מסגרת זהב'], 'הילה אש': ['מסגרת כתומה', 'מסגרת כתומה'],
  'עולם ראשון': ['פרק ראשון', 'פרק ראשון'], 'סיימו את כל השלבים בעולם הראשון': ['סיימו את כל השלבים בפרק הראשון', 'סיימו את כל השלבים בפרק הראשון'],
};
export const calmCopy = (str, skin) => { const r = CALM[str]; return r && (skin === 'bagrut' || skin === 'adult') ? r[skin === 'bagrut' ? 0 : 1] : str; };
export function tone(key, skin, vars = {}) {
  const row = TONE[key]; let t = row ? (row[skin] ?? row.kids) : key;
  for (const [k, v] of Object.entries(vars)) t = t.replaceAll('{' + k + '}', v);
  return t;
}
export const gradeLabel = p => p ? (+p.grade === 13 ? GRADES[13] : `כיתה ${GRADES[p.grade] || ''}`) + (+p.grade >= 10 ? ` · ${LEVELS[p.level] || ''}` : '') : '';
export const WORLDS = [
  { name: 'אי הקוקוסים', icon: '🌴', bg: ['#14b8a6', '#0ea5e9'], boss: '🦀', bossName: 'סרטן הענק', story: 'גלים מביאים מילים חדשות — כבשו את החוף!' },
  { name: 'יער הלחשים', icon: '🌲', bg: ['#22c55e', '#15803d'], boss: '🐺', bossName: 'זאב הצללים', story: 'העצים לוחשים באנגלית. תקשיבו היטב…' },
  { name: 'מדבר החולות', icon: '🏜️', bg: ['#f59e0b', '#ea580c'], boss: '🦂', bossName: 'עקרב הזהב', story: 'חול לוהט, מילים נדירות. מי ישרוד?' },
  { name: 'הרי השלג', icon: '🏔️', bg: ['#60a5fa', '#6366f1'], boss: '🦣', bossName: 'ממותת הקרח', story: 'הקפיאו את השגיאות לפני שהן קופאות אתכם.' },
  { name: 'הר הגעש', icon: '🌋', bg: ['#f97316', '#dc2626'], boss: '🦖', bossName: 'דינו הלבה', story: 'הלבה רותחת — רק תשובות מהירות מצילות!' },
  { name: 'מעמקי הים', icon: '🌊', bg: ['#0284c7', '#1e3a8a'], boss: '🦈', bossName: 'כריש הסערה', story: 'צללו לעומק אוצר המילים.' },
  { name: 'ממלכת הטירות', icon: '🏰', bg: ['#a855f7', '#6d28d9'], boss: '🦇', bossName: 'עטלף הטירה', story: 'המלך דורש אוצר מילים מלכותי.' },
  { name: 'ארץ הממתקים', icon: '🍭', bg: ['#ec4899', '#f472b6'], boss: '🐊', bossName: 'תנין הסוכר', story: 'מתוק… אבל הבוס חמוץ. היזהרו!' },
  { name: 'גלקסיית הכוכבים', icon: '🌌', bg: ['#4338ca', '#1e1b4b'], boss: '👾', bossName: 'חייזר הכוכבים', story: 'שיגרו מילים לחלל החיצון.' },
  { name: 'עיר הרובוטים', icon: '🏙️', bg: ['#64748b', '#0f766e'], boss: '🤖', bossName: 'מגה־רובוט', story: 'תכנתו את המוח שלכם באנגלית.' },
  { name: 'מערת הדרקון', icon: '🐉', bg: ['#b91c1c', '#7c2d12'], boss: '🐲', bossName: 'מלך הדרקונים', story: 'הדרקון שומר על המילים האחרונות.' },
];
/** Adult skin for the post-12 tracks (review #1: no coconut islands / giant crabs for university students). */
/** review #3 #2: each post-12 track has its own chapter themes (academic / tech / general advanced) */
export const WORLDS_ACAD = [
  { name: 'יסודות אקדמיים', icon: '📘', bg: ['#334155', '#1e293b'], boss: '📝', bossName: 'סיכום הקורס', story: 'מילים שחוזרות בכל מאמר ובכל קורס.' },
  { name: 'ספריית המחקר', icon: '📚', bg: ['#3f3f46', '#27272a'], boss: '📜', bossName: 'מאמר מדעי', story: 'קוראים תקצירים בלי מילון.' },
  { name: 'מעבדה', icon: '🔬', bg: ['#155e75', '#164e63'], boss: '🧪', bossName: 'ניסוי מסכם', story: 'הגדרות מדויקות, תוצאות מדויקות.' },
  { name: 'חדר הסמינר', icon: '🏛️', bg: ['#4c1d95', '#2e1065'], boss: '🎓', bossName: 'עבודת סמינר', story: 'לנסח טיעון באנגלית אקדמית.' },
  { name: 'כנס בינלאומי', icon: '🌐', bg: ['#065f46', '#064e3b'], boss: '🎤', bossName: 'הרצאת מליאה', story: 'להבין דוברים מכל העולם.' },
  { name: 'מערכת העיתון', icon: '📰', bg: ['#7c2d12', '#431407'], boss: '🖋️', bossName: 'מאמר מערכת', story: 'אוצר מילים של עיתונות איכות.' },
  { name: 'ארכיון', icon: '🗂️', bg: ['#57534e', '#292524'], boss: '📖', bossName: 'כתב יד נדיר', story: 'מילים נדירות ומדויקות.' },
  { name: 'אולם ההרצאות', icon: '🎙️', bg: ['#9d174d', '#500724'], boss: '📋', bossName: 'הרצאת סיום', story: 'להבין הרצאה שלמה באנגלית.' },
];
export const WORLDS_TECH = [
  { name: 'שורת הפקודה', icon: '💻', bg: ['#14532d', '#052e16'], boss: '🐛', bossName: 'באג עקשן', story: 'המילים שמופיעות בכל README ובכל הודעת שגיאה.' },
  { name: 'מרכז הנתונים', icon: '🗄️', bg: ['#1e3a8a', '#172554'], boss: '🖥️', bossName: 'שרת ראשי', story: 'מונחים מתיעוד טכני ומקוד אמיתי.' },
  { name: 'רשת ואבטחה', icon: '🔐', bg: ['#7f1d1d', '#450a0a'], boss: '🛡️', bossName: 'מתקפת סייבר', story: 'פרוטוקולים, הרשאות והצפנה.' },
  { name: 'משרד ההייטק', icon: '💼', bg: ['#3730a3', '#1e1b4b'], boss: '📊', bossName: 'מצגת למשקיעים', story: 'אנגלית של ישיבות, מיילים ומצגות.' },
];
export const WORLDS_C1 = [
  { name: 'העיר הגדולה', icon: '🏙️', bg: ['#334155', '#0f172a'], boss: '🚇', bossName: 'שעת העומס', story: 'אוצר מילים של חיים, עבודה ושירותים בעיר.' },
  { name: 'חדשות ותקשורת', icon: '📰', bg: ['#7c2d12', '#431407'], boss: '📺', bossName: 'מהדורה מרכזית', story: 'להבין כתבה, פודקאסט וראיון בלי תרגום.' },
  { name: 'תרבות ובידור', icon: '🎭', bg: ['#9d174d', '#500724'], boss: '🎬', bossName: 'ערב בכורה', story: 'סרטים, מוזיקה וביקורות.' },
  { name: 'מסע לחו״ל', icon: '✈️', bg: ['#0e7490', '#164e63'], boss: '🛂', bossName: 'ביקורת גבולות', story: 'להסתדר בכל מקום באנגלית.' },
];
export const WORLDS_C2 = [
  { name: 'עולם העסקים', icon: '📈', bg: ['#3730a3', '#1e1b4b'], boss: '🤝', bossName: 'משא ומתן', story: 'חוזים, שווקים וישיבות הנהלה.' },
  { name: 'חברה ופוליטיקה', icon: '🗳️', bg: ['#1e3a8a', '#172554'], boss: '🎙️', bossName: 'עימות טלוויזיוני', story: 'לנסח עמדה ולהבין ניואנסים.' },
  { name: 'ספרות והגות', icon: '📖', bg: ['#57534e', '#292524'], boss: '✒️', bossName: 'מסה ספרותית', story: 'מילים נדירות, מדויקות ועשירות.' },
  { name: 'טבע וסביבה', icon: '🌍', bg: ['#065f46', '#064e3b'], boss: '🌋', bossName: 'סופת על', story: 'מדע, אקלים ותגליות.' },
];
export const WORLDS_ADULT = WORLDS_ACAD;
const ADULT_WORLDS = { acad: WORLDS_ACAD, tech: WORLDS_TECH, c1: WORLDS_C1, c2: WORLDS_C2 };
/** review #2 #11: chapters made only of fast-review (⚡) stages get their own theme instead of repeating a world */
export const FAST_WORLD = { name: 'חזרה מהירה', icon: '⚡', bg: ['#854d0e', '#422006'], boss: '⏱️', bossName: 'סבב בזק', story: 'מילים שכבר פגשתם ברשימות של משרד החינוך. פתוח תמיד, אפשר לדלג.' };
export const isAdultTrack = t => ['acad', 'tech', 'c1', 'c2'].includes(t);
export const worldsFor = t => isAdultTrack(t) ? ADULT_WORLDS[t] : WORLDS;
/** stages per chapter: 8; review #4: adult tracks spread their non-fast stages over their own themes (every theme used, no 1-stage chapter) */
export let PER_WORLD = 8;
export let D = null;           // current track data
let onTrackLoad = null;
export const setOnTrackLoad = f => { onTrackLoad = f; };
const cache = {};
export const loaded = t => cache[t];
export async function loadTrack(track) {
  if (!cache[track]) {
    const r = await fetch(`data/${track}.json`); const d = await r.json();
    d.byN = new Map(d.words.map(w => [w.n, w]));
    d.stageOf = new Map(); d.stages.forEach((b, i) => b.forEach(n => d.stageOf.set(n, i)));
    const nt = isAdultTrack(track) ? ADULT_WORLDS[track].length : 0;
    d.pw = nt ? Math.max(4, Math.min(8, Math.ceil((d.fast ?? d.stages.length) / nt))) : 8;
    d.worlds = Math.ceil(d.stages.length / d.pw);
    // review #5: a trailing ⚡ chapter of <3 stages is merged into the previous ⚡ chapter (tech had a 1-stage last chapter)
    if (nt && d.fast != null && d.worlds > 1 && d.stages.length - (d.worlds - 1) * d.pw < 3 && (d.worlds - 2) * d.pw >= d.fast) d.worlds--;
    d.read ||= []; d.talk ||= [];
    cache[track] = d;
  }
  PER_WORLD = cache[track].pw;
  onTrackLoad?.(cache[track]);
  return (D = cache[track]);
}
export const W = n => D.byN.get(+n);
export const stageWords = i => D.stages[i].map(W);
export const worldOf = i => Math.min(Math.floor(i / PER_WORLD), D.worlds - 1);
/** first stage after chapter wi (the last chapter runs to the end of the track) */
export const chapterEnd = wi => wi >= D.worlds - 1 ? D.stages.length : Math.min(D.stages.length, (wi + 1) * PER_WORLD);
export function worldAt(wi) {
  const L = worldsFor(D && D.track);
  if (D && D.fast != null && isAdultTrack(D.track) && wi * PER_WORLD >= D.fast) {
    const f0 = Math.ceil(D.fast / PER_WORLD), nf = D.worlds - f0;
    return { ...FAST_WORLD, name: FAST_WORLD.name + (nf > 1 ? ` ${wi - f0 + 1}/${nf}` : '') };
  }
  return L[wi % L.length];
}
export const world = i => worldAt(worldOf(i));
/** the ONE source for chapter/boss names on every screen (map, stage header, boss arena, result, parent area).
 *  bagrut: neutral "פרק N · שלבים a–b" + "בוחן פרק N"; adult: its own academic chapter names; kids/arcade: islands. */
export function chapterMeta(wi, skin) {
  const w = worldAt(wi), n = wi + 1, a = wi * PER_WORLD + 1, b = chapterEnd(wi);
  const fast = D && D.fast != null && wi * PER_WORLD >= D.fast;
  const range = a === b ? `שלב ${a}` : `שלבים ${a}–${b}`;
  if (skin === 'bagrut') return { ...w, n, icon: fast ? '⚡' : w.icon, name: `פרק ${n}`, sub: (fast ? 'חזרה מהירה · ' : '') + range, label: 'פרק', boss: '📝', bossName: `בוחן פרק ${n}`, bossLabel: 'בוחן', story: fast ? w.story : null };
  if (skin === 'adult') return { ...w, n, sub: range, label: 'פרק', bossLabel: 'אתגר הפרק' };
  return { ...w, n, sub: range, label: 'אי', bossLabel: 'בוס האי' };
}

/** k wrong options for word w (field = 'he' | 'en'), same part of speech first, never a synonym/duplicate */
export function distractors(w, k = 3, field = 'he', prefer = []) {
  const out = [], seen = new Set([w[field].trim()]);
  const okx = x => x && !seen.has(x[field].trim()) && !overlaps(w, x) && !out.some(y => overlaps(x, y));
  const cat = posCat(w.pos), si = D.stageOf.get(w.n) ?? 0;
  const near = D.stages.slice(Math.max(0, si - 6), si + 4).flat().map(W);
  const pools = [shuffle(prefer).filter(x => posCat(x.pos) === cat), shuffle(near).filter(x => posCat(x.pos) === cat), shuffle(prefer), shuffle(near), shuffle(D.words)];
  for (const p of pools) for (const x of p) { if (out.length >= k) return out; if (okx(x)) { out.push(x); seen.add(x[field].trim()); } }
  return out;
}
/** sentences for a stage; padded with earlier-stage sentences (spaced review) */
export function stageSentences(i, want = 6) {
  const own = shuffle(D.stages[i].flatMap(n => (D.sent[n] || []).map(s => ({ ...s, n }))));
  const prev = shuffle(D.stages.slice(Math.max(0, i - 8), i).flat().flatMap(n => (D.sent[n] || []).map(s => ({ ...s, n }))));
  const next = shuffle(D.stages.slice(i + 1, i + 3).flat().flatMap(n => (D.sent[n] || []).map(s => ({ ...s, n }))));
  return [...own, ...prev, ...next].slice(0, Math.max(want, Math.min(own.length, 8)));
}
/** a clean single word for the letter-scramble game, else null */
export function scrambleWord(w) {
  const first = w.en.split('/')[0].trim();
  return /^[a-z]{3,11}$/i.test(first) ? first.toLowerCase() : null;
}
/** short phrase for word-tile ordering (2–4 plain words), else null */
export function phraseTiles(w) {
  const t = w.en.trim();
  if (/[\/()…,;]|\b(sb|sth|etc)\b/.test(t)) return null;
  const parts = t.split(/\s+/); return parts.length >= 2 && parts.length <= 4 && parts.every(p => /^[a-z'?!.-]+$/i.test(p)) ? parts : null;
}
