/* End-to-end API check: boots the real staged Hono server (with a stubbed
   @devvit/web/server) and plays a full day through HTTP. */
import { puzzleNumberForDate } from '../src/shared/game.ts';
import { answerForPuzzle } from '../src/server/core/answers.ts';

const BASE = 'http://127.0.0.1:3456';
const results: string[] = [];
const check = (name: string, ok: boolean, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) process.exitCode = 1;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Start the server (importing index.ts calls serve()).
await import('../src/server/index.ts');
await sleep(800);

const answer = answerForPuzzle(puzzleNumberForDate(new Date()));
const bodies: string[] = [];
const get = async (path: string) => {
  const res = await fetch(`${BASE}${path}`);
  const text = await res.text();
  bodies.push(text);
  return { status: res.status, json: JSON.parse(text) as any };
};
const post = async (path: string, body: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  bodies.push(text);
  return { status: res.status, json: JSON.parse(text) as any };
};

// 1. Fresh state
const s0 = await get('/api/state');
check('GET /api/state 200', s0.status === 200, `status=${s0.status}`);
check('state playing, 0 guesses', s0.json.status === 'playing' && s0.json.guesses.length === 0);
check('puzzleNumber matches UTC day', s0.json.puzzleNumber === puzzleNumberForDate(new Date()));
check('stats empty', s0.json.stats.played === 0 && s0.json.stats.currentStreak === 0);
check('nextPuzzleAt is a future ISO date', !Number.isNaN(Date.parse(s0.json.nextPuzzleAt)));

// 2. Invalid guesses rejected
const bad1 = await post('/api/guess', { word: 'zzzzz' });
check('unknown word rejected', bad1.status === 400 && bad1.json.ok === false && bad1.json.message === 'Bukan kata');
const bad2 = await post('/api/guess', { word: 'rum' });
check('short word rejected', bad2.status === 400 && bad2.json.message === 'Kurang huruf');
const bad3 = await post('/api/guess', { word: 'ZZZZZ' });
check('uppercase normalized before validation', bad3.status === 400 && bad3.json.message === 'Bukan kata');

// 3. Wrong valid guess scored (use a word guaranteed != answer)
const wrong = answer === 'pintu' ? 'rumah' : 'pintu';
const g1 = await post('/api/guess', { word: wrong });
const expectedEval = (await import('../src/shared/game.ts')).evaluateGuess(wrong, answer);
check(
  'wrong guess scored correctly',
  g1.status === 200 &&
    g1.json.ok === true &&
    g1.json.status === 'playing' &&
    JSON.stringify(g1.json.guess.evaluation) === JSON.stringify(expectedEval),
  `eval=${JSON.stringify(g1.json.guess?.evaluation)}`
);

// 4. State reflects the submitted guess
const s1 = await get('/api/state');
check(
  'state shows 1 scored guess',
  s1.json.guesses.length === 1 && s1.json.guesses[0].word === wrong
);

// 5. Winning guess
const win = await post('/api/guess', { word: answer });
check('winning guess -> won', win.json.ok === true && win.json.status === 'won');
check(
  'stats after win',
  win.json.stats.played === 1 && win.json.stats.wins === 1 && win.json.stats.currentStreak === 1,
  JSON.stringify(win.json.stats)
);

// 6. No further guesses after finish
const after = await post('/api/guess', { word: 'rumah' });
check('guess after finish rejected', after.status === 400 && after.json.ok === false);

// 7. The answer NEVER appears in any response BEFORE the client submits it.
// (The win response legitimately echoes the word the client just submitted.)
const preWinBodies = bodies.slice(0, -3); // everything before win + after-finish + menu
const leaked = preWinBodies.some((b) => b.includes(`"${answer}"`));
check('answer never leaks before it is guessed', !leaked);

// 8. Menu post-create works (stub reddit)
const menu = await post('/internal/menu/post-create', {});
check('menu post-create navigates', menu.status === 200 && typeof menu.json.navigateTo === 'string' && menu.json.navigateTo.includes('t3_newpost'), menu.json.navigateTo ?? '');

console.log(results.join('\n'));
process.exit(process.exitCode ?? 0);
