/**
 * Server-only answer logic for Kata Hari Ini.
 *
 * This module lives under src/server/ on purpose: the daily answer and the
 * full word lists must NEVER reach the client bundle. (Before this split,
 * src/shared/game.ts imported the lists and Vite shipped all 1,100 answers
 * + 9,018 guesses inside dist/client/game.js — anyone could read the
 * puzzle number from the UI and compute the answer offline. Fixed
 * 2026-11-29; the client now imports only WORD_LENGTH, MAX_GUESSES,
 * shareGrid and types from src/shared/game.ts.)
 */
import { ANSWERS, GUESS_SET } from './words.ts';
import { MAX_GUESSES, WORD_LENGTH } from '../../shared/game.ts';
import type { DayState } from '../../shared/game.ts';

/** Deterministic daily answer: same word for every player on the same UTC day. */
export const answerForPuzzle = (puzzleNumber: number): string =>
  ANSWERS[((puzzleNumber % ANSWERS.length) + ANSWERS.length) % ANSWERS.length]!;

/** True when `word` is a valid 5-letter guess (a-z, in the guess list). */
export const isValidGuess = (word: string): boolean =>
  word.length === WORD_LENGTH && /^[a-z]{5}$/.test(word) && GUESS_SET.has(word);

/** Validate a submitted guess against the current day state. Returns an error message or null. */
export const validateGuess = (word: string, day: DayState): string | null => {
  if (day.status !== 'playing') return 'Puzzle hari ini sudah selesai.';
  if (word.length !== WORD_LENGTH) return 'Kurang huruf';
  if (!/^[a-z]{5}$/.test(word)) return 'Hanya huruf a-z';
  if (!GUESS_SET.has(word)) return 'Bukan kata';
  if (day.guesses.length >= MAX_GUESSES) return 'Kesempatan habis';
  return null;
};
