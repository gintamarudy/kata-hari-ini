/**
 * Per-user, per-day persistence.
 *
 * Storage is a tiny key/value interface so the logic is unit-testable with an
 * in-memory fake; the real server passes the Devvit Redis client, which has
 * the same get/set shape for string values.
 *
 * Keys:
 *   khi:day:{userId}:{puzzleNumber}   -> DayState JSON
 *   khi:stats:{userId}                -> PlayerStats JSON
 *
 * The answer word is derived server-side from the puzzle number and is NEVER
 * stored in, or sent to, the client.
 */
import {
  applyFinishedDay,
  applyGuess,
  emptyStats,
  evaluateGuess,
  newDayState,
  puzzleNumberForDate,
} from '../../shared/game.ts';
import { answerForPuzzle, validateGuess } from './answers.ts';
import type { DayState, PlayerStats } from '../../shared/game.ts';

export type KeyValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
};

export const dayKey = (userId: string, puzzleNumber: number): string =>
  `khi:day:${userId}:${puzzleNumber}`;

export const statsKey = (userId: string): string => `khi:stats:${userId}`;

const parseDay = (raw: string | null, puzzleNumber: number): DayState => {
  if (!raw) return newDayState(puzzleNumber);
  try {
    const parsed = JSON.parse(raw) as DayState;
    if (parsed.puzzleNumber !== puzzleNumber || !Array.isArray(parsed.guesses)) {
      return newDayState(puzzleNumber);
    }
    return parsed;
  } catch {
    return newDayState(puzzleNumber);
  }
};

const parseStats = (raw: string | null): PlayerStats => {
  if (!raw) return emptyStats();
  try {
    const parsed = JSON.parse(raw) as PlayerStats;
    if (typeof parsed.played !== 'number' || !Array.isArray(parsed.distribution)) {
      return emptyStats();
    }
    return parsed;
  } catch {
    return emptyStats();
  }
};

export type LoadedState = {
  day: DayState;
  stats: PlayerStats;
  puzzleNumber: number;
};

export const loadState = async (
  store: KeyValueStore,
  userId: string,
  now: Date
): Promise<LoadedState> => {
  const puzzleNumber = puzzleNumberForDate(now);
  const [dayRaw, statsRaw] = await Promise.all([
    store.get(dayKey(userId, puzzleNumber)),
    store.get(statsKey(userId)),
  ]);
  return { day: parseDay(dayRaw, puzzleNumber), stats: parseStats(statsRaw), puzzleNumber };
};

/** Recompute colours for stored guesses (server-side only). */
export const scoreGuesses = (day: DayState): { word: string; evaluation: ReturnType<typeof evaluateGuess> }[] => {
  const answer = answerForPuzzle(day.puzzleNumber);
  return day.guesses.map((word) => ({ word, evaluation: evaluateGuess(word, answer) }));
};

export type SubmitOutcome =
  | { ok: true; day: DayState; stats: PlayerStats; word: string; evaluation: ReturnType<typeof evaluateGuess> }
  | { ok: false; message: string };

/**
 * Submit one guess. Validates, scores, persists the day state and — when the
 * day finishes (win or 6 guesses) — folds the result into lifetime stats.
 */
export const submitGuess = async (
  store: KeyValueStore,
  userId: string,
  word: string,
  now: Date
): Promise<SubmitOutcome> => {
  const { day, stats, puzzleNumber } = await loadState(store, userId, now);
  const error = validateGuess(word, day);
  if (error) return { ok: false, message: error };

  const answer = answerForPuzzle(puzzleNumber);
  const { day: nextDay, evaluation } = applyGuess(day, word, answer);
  const wasFinished = day.status !== 'playing';
  let nextStats = stats;
  if (!wasFinished && nextDay.status !== 'playing') {
    nextStats = applyFinishedDay(
      stats,
      puzzleNumber,
      nextDay.status === 'won',
      nextDay.guesses.length
    );
    await store.set(statsKey(userId), JSON.stringify(nextStats));
  }
  await store.set(dayKey(userId, puzzleNumber), JSON.stringify(nextDay));
  return { ok: true, day: nextDay, stats: nextStats, word, evaluation };
};
