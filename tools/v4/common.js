// shared helpers for the eq-4.0.0 visual-upgrade checks
const { chromium } = require(process.env.PW || '/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core');
const BASE = (process.env.EQ_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LEVEL = { 10: '4 יח״ל', 11: '5 יח״ל', 12: '3 יח״ל', 131: 'אקדמי', 132: 'טכנולוגית', 133: 'שפת אם', 134: 'C1' };
const HE = { 1: 'א׳', 2: 'ב׳', 3: 'ג׳', 4: 'ד׳', 5: 'ה׳', 6: 'ו׳', 7: 'ז׳', 8: 'ח׳', 9: 'ט׳', 10: 'י׳', 11: 'י״א', 12: 'י״ב' };
const wipe = page => page.evaluate(() => new Promise(r => { localStorage.clear(); sessionStorage.clear(); const q = indexedDB.deleteDatabase('englishQuest'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
async function launch() { return chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }); }
async function onboard(page, grade, name = 'בדיקה') {
  await page.goto(BASE + '/manifest.webmanifest'); await wipe(page);
  await page.goto(BASE + '/#/', { waitUntil: 'networkidle' });
  await page.click(grade > 100 ? 'button.gradebtn.wide' : `button.gradebtn[aria-label="כיתה ${HE[grade]}"]`);
  if (grade >= 10) { await page.waitForSelector('button.track-card'); await page.locator('button.track-card', { hasText: LEVEL[grade] }).click(); }
  await page.fill('input.name', name); await page.click('button.avpick');
  await page.waitForSelector('.mapv .hud', { timeout: 15000 });
}
module.exports = { BASE, sleep, LEVEL, HE, wipe, launch, onboard };
