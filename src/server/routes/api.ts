import { Hono } from 'hono';
import { context, redis } from '@devvit/web/server';
import { loadState, scoreGuesses, submitGuess } from '../core/store.ts';
import type { KeyValueStore } from '../core/store.ts';
import { msUntilNextPuzzle } from '../../shared/game.ts';
import type { ErrorResponse, GuessResponse, StateResponse } from '../../shared/api.ts';

export const api = new Hono();

const requireUser = (): string | null => context.userId ?? null;

/**
 * Adapt the Devvit Redis client to the store's KeyValueStore contract.
 * Redis `get` resolves `undefined` for a missing key; the store treats
 * `null` as missing, so map `undefined` to `null` at this boundary.
 */
const store: KeyValueStore = {
  get: async (key: string) => (await redis.get(key)) ?? null,
  set: async (key: string, value: string) => {
    await redis.set(key, value);
  },
};

api.get('/state', async (c) => {
  const userId = requireUser();
  if (!userId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Sign in to Reddit to play.' }, 401);
  }
  try {
    const now = new Date();
    const { day, stats, puzzleNumber } = await loadState(store, userId, now);
    const nextPuzzleAt = new Date(now.getTime() + msUntilNextPuzzle(now)).toISOString();
    return c.json<StateResponse>({
      puzzleNumber,
      guesses: scoreGuesses(day),
      status: day.status,
      stats,
      nextPuzzleAt,
    });
  } catch (error) {
    console.error('GET /api/state failed:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not load game state.' }, 500);
  }
});

api.post('/guess', async (c) => {
  const userId = requireUser();
  if (!userId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Sign in to Reddit to play.' }, 401);
  }
  try {
    const body = (await c.req.json()) as { word?: unknown };
    const word = typeof body.word === 'string' ? body.word.trim().toLowerCase() : '';
    const outcome = await submitGuess(store, userId, word, new Date());
    if (!outcome.ok) {
      return c.json<GuessResponse>({ ok: false, message: outcome.message }, 400);
    }
    return c.json<GuessResponse>({
      ok: true,
      guess: { word: outcome.word, evaluation: outcome.evaluation },
      status: outcome.day.status,
      guessesUsed: outcome.day.guesses.length,
      stats: outcome.stats,
    });
  } catch (error) {
    console.error('POST /api/guess failed:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not submit guess.' }, 500);
  }
});
