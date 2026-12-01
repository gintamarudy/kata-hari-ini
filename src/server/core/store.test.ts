import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadState, scoreGuesses, submitGuess } from './store.ts';
import type { KeyValueStore } from './store.ts';
import { answerForPuzzle, isValidGuess, validateGuess } from './answers.ts';
import { ANSWERS, GUESS_SET } from './words.ts';
import { newDayState, puzzleNumberForDate, utcDayNumber } from '../../shared/game.ts';

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    get: async (key: string) => data.get(key) ?? null,
    set: async (key: string, value: string) => {
      data.set(key, value);
    },
  };
};

void describe('server store (fake Redis)', () => {
  void it('fresh user gets an empty day and empty stats', async () => {
    const store = memoryStore();
    const state = await loadState(store, 'user-1', new Date('2026-11-29T12:00:00Z'));
    assert.equal(state.day.status, 'playing');
    assert.deepEqual(state.day.guesses, []);
    assert.equal(state.stats.played, 0);
  });

  void it('a wrong guess is stored and scored, and the answer is never in the store', async () => {
    const store = memoryStore();
    const now = new Date('2026-11-29T12:00:00Z');
    const res = await submitGuess(store, 'user-1', 'pintu', now);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.day.guesses.length, 1);
    assert.equal(res.day.status, 'playing');
    // No stored value anywhere may contain the answer word for the day.
    const { answerForPuzzle } = await import('./answers.ts');
    const answer = answerForPuzzle(res.day.puzzleNumber);
    for (const value of store.data.values()) {
      assert.ok(!value.includes(`"${answer}"`), 'answer leaked into storage');
    }
    const scored = scoreGuesses(res.day);
    assert.equal(scored.length, 1);
    assert.equal(scored[0]!.word, 'pintu');
  });

  void it('invalid guesses are rejected and not stored', async () => {
    const store = memoryStore();
    const now = new Date('2026-11-29T12:00:00Z');
    const bad = await submitGuess(store, 'user-1', 'zzzzz', now);
    assert.equal(bad.ok, false);
    if (bad.ok) return;
    assert.equal(bad.message, 'Bukan kata');
    const state = await loadState(store, 'user-1', now);
    assert.deepEqual(state.day.guesses, []);
  });

  void it('winning folds the day into stats and blocks further guesses', async () => {
    const store = memoryStore();
    const now = new Date('2026-11-29T12:00:00Z');
    const { answerForPuzzle } = await import('./answers.ts');
    const { puzzleNumberForDate } = await import('../../shared/game.ts');
    const answer = answerForPuzzle(puzzleNumberForDate(now));
    const res = await submitGuess(store, 'user-1', answer, now);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.day.status, 'won');
    assert.equal(res.stats.played, 1);
    assert.equal(res.stats.wins, 1);
    assert.equal(res.stats.currentStreak, 1);
    assert.deepEqual(res.stats.distribution, [1, 0, 0, 0, 0, 0]);
    const again = await submitGuess(store, 'user-1', 'rumah', now);
    assert.equal(again.ok, false);
    const state = await loadState(store, 'user-1', now);
    assert.equal(state.stats.played, 1, 'replay must not double-count stats');
  });

  void it('a new UTC day starts fresh but keeps the streak', async () => {
    const store = memoryStore();
    const { answerForPuzzle } = await import('./answers.ts');
    const { puzzleNumberForDate } = await import('../../shared/game.ts');
    const day1 = new Date('2026-11-29T12:00:00Z');
    const a1 = answerForPuzzle(puzzleNumberForDate(day1));
    await submitGuess(store, 'user-1', a1, day1);
    const day2 = new Date('2026-11-30T12:00:00Z');
    const state2 = await loadState(store, 'user-1', day2);
    assert.deepEqual(state2.day.guesses, []);
    assert.equal(state2.stats.currentStreak, 1);
    const a2 = answerForPuzzle(puzzleNumberForDate(day2));
    assert.notEqual(a2, a1);
    await submitGuess(store, 'user-1', a2, day2);
    const state2b = await loadState(store, 'user-1', day2);
    assert.equal(state2b.stats.currentStreak, 2);
    assert.equal(state2b.stats.played, 2);
  });

  void it('six wrong guesses loses the day and counts as played', async () => {
    const store = memoryStore();
    const now = new Date('2026-11-29T12:00:00Z');
    for (let i = 0; i < 6; i++) {
      const res = await submitGuess(store, 'user-1', 'pintu', now);
      assert.equal(res.ok, true);
    }
    const state = await loadState(store, 'user-1', now);
    assert.equal(state.day.status, 'lost');
    assert.equal(state.stats.played, 1);
    assert.equal(state.stats.wins, 0);
    assert.equal(state.stats.currentStreak, 0);
    assert.equal(state.stats.maxStreak, 0);
  });
});

void describe('daily word selection (server-only answers)', () => {
  void it('same UTC date gives the same word', () => {
    const a = puzzleNumberForDate(new Date('2026-11-29T00:00:00Z'));
    const b = puzzleNumberForDate(new Date('2026-11-29T23:59:59Z'));
    assert.equal(a, b);
    assert.equal(answerForPuzzle(a), answerForPuzzle(b));
  });

  void it('different UTC dates give different words (spot check over a year)', () => {
    const seen = new Set<string>();
    for (let d = 0; d < 365; d++) {
      const date = new Date(Date.UTC(2026, 0, 1) + d * 86_400_000);
      seen.add(answerForPuzzle(puzzleNumberForDate(date)));
    }
    // 365 consecutive days must not repeat: ANSWERS has 1,100 entries.
    assert.equal(seen.size, 365);
  });

  void it('every answer is a 5-letter lowercase Indonesian word from the list', () => {
    for (const word of ANSWERS) {
      assert.match(word, /^[a-z]{5}$/);
      assert.ok(GUESS_SET.has(word), `${word} should also be guessable`);
    }
    assert.equal(ANSWERS.length, 1100);
  });

  void it('puzzle numbers increase by 1 per UTC day', () => {
    const d1 = utcDayNumber(new Date('2026-11-29T12:00:00Z'));
    const d2 = utcDayNumber(new Date('2026-11-30T12:00:00Z'));
    assert.equal(d2 - d1, 1);
  });
});

void describe('guess validation (server-only)', () => {
  void it('accepts a real Indonesian word', () => {
    assert.equal(isValidGuess('rumah'), true);
    assert.equal(isValidGuess('tidak'), true);
  });

  void it('rejects wrong length, non-letters and unknown words', () => {
    assert.equal(isValidGuess('ruma'), false);
    assert.equal(isValidGuess('rumahh'), false);
    assert.equal(isValidGuess('rum4h'), false);
    assert.equal(isValidGuess('zzzzz'), false);
    assert.equal(isValidGuess('RUMAH'), false);
  });

  void it('validateGuess reports the right errors', () => {
    const day = newDayState(20000);
    assert.equal(validateGuess('rum', day), 'Kurang huruf');
    assert.equal(validateGuess('zzzzz', day), 'Bukan kata');
    assert.equal(validateGuess('rumah', day), null);
    const done = { puzzleNumber: 20000, guesses: ['rumah'], status: 'won' as const };
    assert.equal(validateGuess('rumah', done), 'Puzzle hari ini sudah selesai.');
  });
});
