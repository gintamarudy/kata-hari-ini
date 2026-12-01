/**
 * Core game logic for Kata Hari Ini — pure functions, no I/O.
 * Shared by the server (authoritative) and unit tests.
 *
 * This module deliberately contains NO word lists and NO answer logic:
 * the client imports WORD_LENGTH, MAX_GUESSES, shareGrid and the types
 * from here, so nothing in this file may import src/server/core/words.ts.
 * The daily answer, guess validation and the lists live in
 * src/server/core/answers.ts (server-only). The answer word never leaves
 * the server; the client only ever receives per-letter colours for
 * guesses it already submitted.
 */
export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

/** One tile colour. */
export type LetterResult = 'correct' | 'present' | 'absent';

/** UTC midnight (ms) for a date, and UTC day number since the Unix epoch. */
export const utcDayNumber = (date: Date): number =>
  Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);

/** Puzzle number for a date: UTC days since the Unix epoch. */
export const puzzleNumberForDate = (date: Date): number => utcDayNumber(date);

/** ISO date (YYYY-MM-DD) of a UTC day number. */
export const isoDateForDay = (dayNumber: number): string =>
  new Date(dayNumber * 86_400_000).toISOString().slice(0, 10);

/**
 * Score a guess against the answer, Wordle-style, with correct handling of
 * duplicate letters: greens first, then yellows from the remaining counts.
 */
export const evaluateGuess = (guess: string, answer: string): LetterResult[] => {
  const result: LetterResult[] = ['absent', 'absent', 'absent', 'absent', 'absent'];
  const remaining: Record<string, number> = {};
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) {
      result[i] = 'correct';
    } else {
      remaining[answer[i]!] = (remaining[answer[i]!] ?? 0) + 1;
    }
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;
    const letter = guess[i]!;
    if ((remaining[letter] ?? 0) > 0) {
      result[i] = 'present';
      remaining[letter]!--;
    }
  }
  return result;
};

export type GameStatus = 'playing' | 'won' | 'lost';

/** Per-day progress for one player. */
export type DayState = {
  puzzleNumber: number;
  guesses: string[];
  status: GameStatus;
};

/** Lifetime stats for one player. */
export type PlayerStats = {
  played: number;
  wins: number;
  currentStreak: number;
  maxStreak: number;
  /** Wins by number of guesses used, index 0 = won in 1 guess. */
  distribution: [number, number, number, number, number, number];
  /** ISO date of the last day the player finished a puzzle, or null. */
  lastPlayedDate: string | null;
};

export const emptyStats = (): PlayerStats => ({
  played: 0,
  wins: 0,
  currentStreak: 0,
  maxStreak: 0,
  distribution: [0, 0, 0, 0, 0, 0],
  lastPlayedDate: null,
});

export const newDayState = (puzzleNumber: number): DayState => ({
  puzzleNumber,
  guesses: [],
  status: 'playing',
});

/**
 * Apply a finished day to lifetime stats. `finishedDay` is the UTC day
 * number the puzzle was completed on. The streak counts consecutive WINS:
 * it grows only on a win the day after the previous finished day, resets
 * to 1 on a win after a gap, and resets to 0 on a loss.
 */
export const applyFinishedDay = (
  stats: PlayerStats,
  finishedDay: number,
  won: boolean,
  guessesUsed: number
): PlayerStats => {
  const lastDay = stats.lastPlayedDate ? utcDayNumber(new Date(`${stats.lastPlayedDate}T00:00:00Z`)) : null;
  const continued = lastDay !== null && finishedDay - lastDay === 1;
  const currentStreak = won ? (continued ? stats.currentStreak + 1 : 1) : 0;
  const distribution: PlayerStats['distribution'] = [...stats.distribution];
  if (won && guessesUsed >= 1 && guessesUsed <= MAX_GUESSES) {
    distribution[guessesUsed - 1]! += 1;
  }
  return {
    played: stats.played + 1,
    wins: stats.wins + (won ? 1 : 0),
    currentStreak,
    maxStreak: Math.max(stats.maxStreak, currentStreak),
    distribution,
    lastPlayedDate: isoDateForDay(finishedDay),
  };
};

/** Apply a valid guess; returns the new day state and its evaluation. */
export const applyGuess = (
  day: DayState,
  word: string,
  answer: string
): { day: DayState; evaluation: LetterResult[] } => {
  const evaluation = evaluateGuess(word, answer);
  const guesses = [...day.guesses, word];
  const won = evaluation.every((r) => r === 'correct');
  const status: GameStatus = won ? 'won' : guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
  return { day: { puzzleNumber: day.puzzleNumber, guesses, status }, evaluation };
};

/** Emoji grid for sharing, e.g. "🟩🟨⬜⬜🟩". */
export const shareGrid = (evaluations: LetterResult[][]): string =>
  evaluations
    .map((row) =>
      row.map((r) => (r === 'correct' ? '🟩' : r === 'present' ? '🟨' : '⬜')).join('')
    )
    .join('\n');

/** Milliseconds until the next UTC midnight (next puzzle). */
export const msUntilNextPuzzle = (now: Date): number => {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return next - now.getTime();
};
