/**
 * Headless-Brave playthrough for Kata Hari Ini (built client + stub API).
 *
 * Scenarios: (1) WIN run — board, how-to modal, wrong guess, win, share
 * modal, streak; (2) LOSS run (fresh server) — 6 wrong guesses, loss modal.
 * Saves screenshots to verification/shot-*.png and prints PASS/FAIL lines.
 *
 * Run: node --experimental-strip-types --no-warnings=ExperimentalWarning \
 *   verification/playthrough.mjs
 *
 * Requires: brave-browser on PATH, dist/ built, ports 3457 + 9223 free.
 */
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { answerForPuzzle, } from '../src/server/core/answers.ts';
import { GUESS_SET } from '../src/server/core/words.ts';
import { puzzleNumberForDate } from '../src/shared/game.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'verification');
const API_PORT = 3457;
const CDP_PORT = 9223;
const GAME_URL = `http://127.0.0.1:${API_PORT}/game.html`;
const PROXY = process.env.HTTPS_PROXY ?? '';

const results = [];
const check = (name, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ANSWER = answerForPuzzle(puzzleNumberForDate(new Date()));
const WRONG = [...GUESS_SET].filter((w) => w !== ANSWER).slice(0, 6);
console.log(`puzzle #${puzzleNumberForDate(new Date())} answer=${ANSWER} wrong=${WRONG.join(',')}`);

// ---------- server lifecycle ----------
let serverProc = null;
const startServer = async () => {
  serverProc = spawn(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings=ExperimentalWarning',
      join(ROOT, 'verification', 'playthrough-server.mjs'), String(API_PORT)],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  serverProc.stdout.on('data', (d) => process.stdout.write(`[server] ${d}`));
  serverProc.stderr.on('data', (d) => process.stdout.write(`[server:err] ${d}`));
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${API_PORT}/api/state`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('playthrough server did not come up');
};
const stopServer = async () => {
  if (serverProc) {
    serverProc.kill('SIGTERM');
    await sleep(500);
    serverProc = null;
  }
};

// ---------- brave + CDP ----------
let braveProc = null;
let braveLaunchError = null;
let ws = null;
let msgId = 0;
const pending = new Map();
const pageErrors = [];
const consoleErrors = [];

const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++msgId;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
  setTimeout(() => {
    if (pending.has(id)) { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }
  }, 30000);
});
const js = async (expression) => {
  const res = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) throw new Error(`page JS error: ${JSON.stringify(res.exceptionDetails).slice(0, 300)}`);
  return res.result.value;
};
const shot = async (name) => {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
  console.log(`shot: ${name}.png`);
};
const clickButton = async (label) => js(
  `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`,
);
const waitFor = async (fn, timeoutMs = 15000, label = 'condition') => {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e.message; }
    await sleep(200);
  }
  throw new Error(`timeout waiting for ${label}: last=${JSON.stringify(last)}`);
};
const keyEvent = async (key, code, text, vk) => {
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text, windowsVirtualKeyCode: vk });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
};
const typeWord = async (word) => {
  for (const ch of word) {
    await keyEvent(ch, `Key${ch.toUpperCase()}`, ch, ch.toUpperCase().charCodeAt(0));
    await sleep(60);
  }
  await keyEvent('Enter', 'Enter', '\r', 13);
};
const boardRows = () => js(
  `[...document.querySelectorAll('[role="grid"] > div')].map((r) => [...r.children].map((t) => t.className))`,
);
const scoredRows = async () => (await boardRows()).filter((row) =>
  row.some((c) => c.includes('538d4e') || c.includes('b59f3b') || c.includes('787c7e')),
).length;
const headings = () => js(`[...document.querySelectorAll('h2')].map((h) => h.textContent)`);

const startBrave = async () => {
  // Brave (reinstalled 2026-11-29 via ~/workspace/brave/reinstall.sh);
  // override with CHROME_BIN to use a different Chromium.
  const chromeBin = process.env.CHROME_BIN ?? 'brave-browser';
  braveProc = spawn(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    '--ignore-certificate-errors',
    ...(PROXY ? ['--proxy-server=' + PROXY, '--proxy-bypass-list=127.0.0.1,localhost'] : []),
    `--remote-debugging-port=${CDP_PORT}`,
    '--window-size=390,844',
    '--user-data-dir=/tmp/brave-playthrough',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  // A spawn failure surfaces as an 'error' event: record it instead of
  // crashing the driver; startBrave below turns it into a clean error.
  braveProc.on('error', (err) => { braveLaunchError = err; });
  await sleep(1000);
  if (braveLaunchError) throw new Error(`cannot launch browser: ${braveLaunchError.message}`);
  braveProc.stdout.on('data', (d) => process.stdout.write(`[brave] ${d}`));
  braveProc.stderr.on('data', (d) => process.stdout.write(`[brave:err] ${d}`));
  await waitFor(async () => {
    if (braveLaunchError) throw new Error(`cannot launch browser: ${braveLaunchError.message}`);
    try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`); return r.ok; }
    catch { return false; }
  }, 30000, 'brave devtools');
  const target = await (await fetch(
    `http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(GAME_URL)}`,
    { method: 'PUT' },
  )).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id).resolve(msg.result ?? msg.error);
      pending.delete(msg.id);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      pageErrors.push(JSON.stringify({ text: d.text, desc: d.exception?.description ?? '', url: d.url ?? '' }).slice(0, 1200));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    }
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
};

const waitBoard = async () => waitFor(async () => {
  const h1 = await js(`document.querySelector('h1')?.textContent ?? ''`);
  const grid = await js(`!!document.querySelector('[role="grid"]')`);
  const err = await js(`document.body.innerText.includes('Gagal memuat')`);
  if (err) throw new Error('client shows load error');
  return h1 === 'Kata Hari Ini' && grid;
}, 20000, 'board to load');

// ---------- scenarios ----------
const runWin = async () => {
  console.log('--- scenario: WIN ---');
  await waitBoard();
  const puzzleLine = await js(`document.body.innerText.match(/Puzzle #\\d+/)?.[0] ?? ''`);
  check('board loads, puzzle line shown', puzzleLine === `Puzzle #${puzzleNumberForDate(new Date())}`, puzzleLine);
  const bodyText = await js('document.body.innerText');
  check('answer not in page text before guessing', !bodyText.includes(ANSWER));
  await shot('shot-01-board');

  check('how-to opens', await clickButton('?'));
  await sleep(400);
  check('how-to modal shows Cara Main', (await headings()).includes('Cara Main'));
  await shot('shot-01b-howto');
  check('how-to closes', await clickButton('Main'));
  await sleep(300);

  await typeWord(WRONG[0]);
  await waitFor(async () => (await scoredRows()) >= 1, 8000, 'first guess to score');
  await sleep(900);
  check('wrong guess scored (1 row coloured)', (await scoredRows()) === 1);
  const row0Text = await js(
    `[...document.querySelectorAll('[role="grid"] > div')][0].textContent`,
  );
  check('wrong guess word shown on row 1', row0Text === WRONG[0], row0Text);
  await shot('shot-02-wrong');

  await typeWord(ANSWER);
  await waitFor(async () => (await headings()).some((h) => h.includes('Hebat!')), 8000, 'win modal');
  await sleep(600);
  await shot('shot-03-win');
  const header = await js(`document.querySelector('header')?.innerText ?? ''`);
  check('streak shows 1 after win', header.includes('🔥 1'), header.replace(/\n/g, ' '));
  check('win modal stats present', (await js('document.body.innerText')).includes('Streak'));

  check('share button present', await clickButton('Bagikan Hasil'));
  await sleep(800);
  await shot('shot-04-share');
  // Two paths: clipboard worked (button flips to "Disalin!") or the
  // fallback textarea appears. Read the actual shared text either way.
  let shared = await js(`document.querySelector('textarea')?.value ?? ''`);
  if (!shared) {
    await cdp('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
    shared = await js(`navigator.clipboard.readText().catch(() => '')`);
  }
  const gridOk = shared.includes('🟩') || shared.includes('🟨') || shared.includes('⬜');
  check('share text has emoji grid + puzzle number', gridOk && shared.includes(`Kata Hari Ini #${puzzleNumberForDate(new Date())}`), shared.slice(0, 120));
  check('share text does NOT leak the answer word', !shared.includes(ANSWER));
  await clickButton('Tutup');
};

const runLoss = async () => {
  console.log('--- scenario: LOSS (fresh server) ---');
  await stopServer();
  await startServer();
  await cdp('Page.navigate', { url: GAME_URL });
  await waitBoard();
  for (let i = 0; i < 6; i++) {
    await typeWord(WRONG[i]);
    await waitFor(async () => (await scoredRows()) >= i + 1, 8000, `guess ${i + 1} to score`);
    await sleep(500);
  }
  await waitFor(async () => (await headings()).some((h) => h.includes('Belum berhasil')), 8000, 'loss modal');
  await sleep(600);
  await shot('shot-05-loss');
  const bodyText = await js('document.body.innerText');
  check('loss modal shows stats', bodyText.includes('Streak') && bodyText.includes('Main'));
  check('loss modal does NOT reveal the answer', !bodyText.includes(ANSWER));
  check('6 rows scored', (await scoredRows()) === 6);
  const lossHeader = await js(`document.querySelector('header')?.innerText ?? ''`);
  check('streak resets to 0 after loss', lossHeader.includes('🔥 0'), lossHeader.replace(/\n/g, ' '));
};

// ---------- main ----------
try {
  await startServer();
  await startBrave();
  await runWin();
  await runLoss();
} catch (error) {
  console.error('PLAYTHROUGH ERROR:', error.message);
  process.exitCode = 1;
} finally {
  if (ws) ws.close();
  if (braveProc) braveProc.kill('SIGTERM');
  await stopServer();
}

check('no page JS exceptions', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 1200));
if (consoleErrors.length > 0) console.log('console errors (non-fatal):', consoleErrors.join(' | '));
console.log(results.join('\n'));
process.exit(process.exitCode ?? 0);
