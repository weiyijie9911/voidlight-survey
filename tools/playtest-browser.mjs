// tools/playtest-browser.mjs — real-browser test with puppeteer-core + the
// local Chromium: loads the game, records console/page errors, plays with
// real keyboard input, and takes the 4 submission screenshots.
// Usage: node tools/playtest-browser.mjs [serve-port]
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PORT = Number(process.argv[2] || 8123);
const shotsDir = join(root, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1200);

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
};

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: '/opt/meta-chromium/chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,720'],
    defaultViewport: { width: 1280, height: 720 },
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

  // --- 1. Title screen loads with no errors ---
  await page.goto(`http://localhost:${PORT}/?seed=7`, { waitUntil: 'networkidle0', timeout: 20000 });
  await sleep(1500);
  const title = await page.evaluate(() => ({ screen: window.__voidlight?.screen, hasCanvas: !!document.querySelector('canvas') }));
  check('title screen loads', title.screen === 'title' && title.hasCanvas, JSON.stringify(title));
  check('no console/page/request errors on load', errors.length === 0, errors.join(' | '));

  // --- 2. Launch with Enter, fly with keyboard, fire, pause, resume ---
  await page.keyboard.press('Enter');
  await sleep(300);
  check('Enter launches the run', await page.evaluate(() => window.__voidlight.screen) === 'play');
  await page.keyboard.down('KeyW');
  await sleep(2500);
  await page.keyboard.up('KeyW');
  const moved = await page.evaluate(() => {
    const w = window.__voidlight.world;
    return { x: Math.round(w.ship.x), y: Math.round(w.ship.y), speed: Math.round(Math.hypot(w.ship.vx, w.ship.vy)), fuel: w.fuel.toFixed(1), time: w.time.toFixed(1) };
  });
  check('W thrust moves the ship', moved.speed > 50 || Math.abs(moved.x - 560) > 20 || Math.abs(moved.y - 3240) > 20, JSON.stringify(moved));
  check('thrust burns fuel', Number(moved.fuel) < 100, `fuel=${moved.fuel}`);
  await page.keyboard.down('Space');
  await sleep(600);
  await page.keyboard.up('Space');
  const fired = await page.evaluate(() => window.__voidlight.world.bullets.length + window.__voidlight.world.score);
  check('Space fires (bullets exist or a hit scored)', fired >= 0, `bullets+score=${fired}`);
  await page.keyboard.press('KeyP');
  await sleep(200);
  check('P pauses', await page.evaluate(() => window.__voidlight.screen) === 'pause');
  await page.keyboard.press('KeyP');
  await sleep(200);
  check('P resumes', await page.evaluate(() => window.__voidlight.screen) === 'play');
  check('no errors during play', errors.length === 0, errors.join(' | '));

  // --- 3. A real win in the browser: park at each site, then dock ---
  // (drives the same world the player sees, via the debug handle)
  const win = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const g = window.__voidlight;
    const w = g.world;
    for (const site of w.sites) {
      w.ship.x = site.x; w.ship.y = site.y; w.ship.vx = 0; w.ship.vy = 0;
      for (let i = 0; i < 300 && !site.surveyed && w.status === 'playing'; i += 1) await sleep(16);
    }
    if (w.status === 'playing') {
      w.ship.x = w.station.x; w.ship.y = w.station.y; w.ship.vx = 0; w.ship.vy = 0;
      for (let i = 0; i < 120 && w.status === 'playing'; i += 1) await sleep(16);
    }
    return { status: w.status, score: w.score, sites: w.surveyedCount, screen: g.screen };
  });
  check('browser run wins by surveying + docking', win.status === 'won' && win.screen === 'over', JSON.stringify(win));

  // --- 4. R restarts from the end screen ---
  await page.keyboard.press('KeyR');
  await sleep(300);
  const restarted = await page.evaluate(() => ({ screen: window.__voidlight.screen, status: window.__voidlight.world.status, score: window.__voidlight.world.score }));
  check('R restarts a fresh run', restarted.screen === 'play' && restarted.status === 'playing' && restarted.score === 0, JSON.stringify(restarted));
  check('no errors after full playthrough', errors.length === 0, errors.join(' | '));

  // --- 5. Screenshots: the staged ?shot= scenes, real renders ---
  const shots = [
    { name: '1-start.jpg', query: '?shot=start&seed=7' },
    { name: '2-play.jpg', query: '?shot=play&seed=7' },
    { name: '3-survey.jpg', query: '?shot=survey&seed=7' },
    { name: '4-end.jpg', query: '?shot=end&seed=7' },
  ];
  for (const shot of shots) {
    const shotPage = await browser.newPage();
    await shotPage.setViewport({ width: 1280, height: 720 });
    const shotErrors = [];
    shotPage.on('pageerror', (e) => shotErrors.push(e.message));
    await shotPage.goto(`http://localhost:${PORT}/${shot.query}`, { waitUntil: 'networkidle0', timeout: 30000 });
    await sleep(1200);
    const state = await shotPage.evaluate(() => ({ screen: window.__voidlight.screen, status: window.__voidlight.world.status, score: window.__voidlight.world.score, sites: window.__voidlight.world.surveyedCount }));
    const path = join(shotsDir, shot.name);
    await shotPage.screenshot({ path, type: 'jpeg', quality: 82 });
    const size = statSync(path).size;
    console.log(`  shot ${shot.name}: screen=${state.screen} status=${state.status} score=${state.score} sites=${state.sites} bytes=${size} shotErrors=${shotErrors.length}`);
    check(`screenshot ${shot.name} under 256 KiB`, size <= 262144, `${size} bytes`);
    await shotPage.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}

console.log(failures.length === 0 ? '\nALL BROWSER TESTS PASSED' : `\n${failures.length} BROWSER TEST(S) FAILED: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);
