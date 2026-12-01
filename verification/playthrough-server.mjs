/**
 * Playthrough server: serves the BUILT client (dist/client) plus the REAL
 * game API (src/server/core/store.ts with an in-memory store, fixed test
 * user) on one origin, so headless Brave can play the game end-to-end.
 *
 * This is a test harness only — it is NOT the Devvit server (that runs on
 * Reddit with the real Redis + auth). The /api/* shapes mirror
 * src/server/routes/api.ts exactly.
 *
 * Run: node --experimental-strip-types --no-warnings=ExperimentalWarning \
 *   verification/playthrough-server.mjs [port]
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadState, scoreGuesses, submitGuess } from '../src/server/core/store.ts';
import { msUntilNextPuzzle } from '../src/shared/game.ts';

const PORT = Number(process.argv[2] ?? 3457);
const CLIENT_DIR = join(fileURLToPath(import.meta.url), '..', '..', 'dist', 'client');

const data = new Map();
const store = {
  get: async (key) => data.get(key) ?? null,
  set: async (key, value) => {
    data.set(key, value);
  },
};
const USER_ID = 'u-test-1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.map': 'application/json',
  '.json': 'application/json',
};

const sendJson = (res, status, obj) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  try {
    if (url.pathname === '/api/state' && req.method === 'GET') {
      const now = new Date();
      const { day, stats, puzzleNumber } = await loadState(store, USER_ID, now);
      const nextPuzzleAt = new Date(now.getTime() + msUntilNextPuzzle(now)).toISOString();
      return sendJson(res, 200, {
        puzzleNumber,
        guesses: scoreGuesses(day),
        status: day.status,
        stats,
        nextPuzzleAt,
      });
    }
    if (url.pathname === '/api/guess' && req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw || '{}');
      const word = typeof body.word === 'string' ? body.word.trim().toLowerCase() : '';
      const outcome = await submitGuess(store, USER_ID, word, new Date());
      if (!outcome.ok) return sendJson(res, 400, { ok: false, message: outcome.message });
      return sendJson(res, 200, {
        ok: true,
        guess: { word: outcome.word, evaluation: outcome.evaluation },
        status: outcome.day.status,
        guessesUsed: outcome.day.guesses.length,
        stats: outcome.stats,
      });
    }
    if (req.method === 'GET') {
      const file = url.pathname === '/' ? 'game.html' : url.pathname.slice(1);
      const path = join(CLIENT_DIR, file);
      if (!path.startsWith(CLIENT_DIR)) return sendJson(res, 403, { error: 'forbidden' });
      let body;
      try {
        body = await readFile(path);
      } catch {
        return sendJson(res, 404, { error: 'not found' });
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      return res.end(body);
    }
    return sendJson(res, 404, { error: 'not found' });
  } catch (error) {
    console.error('playthrough-server error:', error);
    return sendJson(res, 500, { error: 'server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`READY http://127.0.0.1:${PORT}/game.html`);
});
