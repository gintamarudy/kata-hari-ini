import type { GameStatus, LetterResult, PlayerStats } from './game.ts';

/** One submitted guess with its server-computed colours. */
export type ScoredGuess = {
  word: string;
  evaluation: LetterResult[];
};

export type StateResponse = {
  puzzleNumber: number;
  guesses: ScoredGuess[];
  status: GameStatus;
  stats: PlayerStats;
  /** ISO timestamp of the next UTC midnight (next puzzle). */
  nextPuzzleAt: string;
};

export type GuessResponse =
  | {
      ok: true;
      guess: ScoredGuess;
      status: GameStatus;
      guessesUsed: number;
      stats: PlayerStats;
    }
  | {
      ok: false;
      message: string;
    };

export type ErrorResponse = {
  status: 'error';
  message: string;
};
