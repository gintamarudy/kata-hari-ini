import { useCallback, useEffect, useRef, useState } from 'react';
import type { GuessResponse, ScoredGuess, StateResponse } from '../../shared/api.ts';
import type { GameStatus, LetterResult, PlayerStats } from '../../shared/game.ts';
import { WORD_LENGTH } from '../../shared/game.ts';

export type KeyState = Record<string, LetterResult>;

export type GameHook = {
  loading: boolean;
  loadError: string | null;
  puzzleNumber: number | null;
  guesses: ScoredGuess[];
  status: GameStatus;
  stats: PlayerStats;
  nextPuzzleAt: string | null;
  current: string;
  toast: string | null;
  submitting: boolean;
  shakeRow: number;
  keyStates: KeyState;
  addLetter: (letter: string) => void;
  deleteLetter: () => void;
  submit: () => Promise<void>;
  dismissToast: () => void;
};

const emptyStats: PlayerStats = {
  played: 0,
  wins: 0,
  currentStreak: 0,
  maxStreak: 0,
  distribution: [0, 0, 0, 0, 0, 0],
  lastPlayedDate: null,
};

export const useGame = (): GameHook => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [guesses, setGuesses] = useState<ScoredGuess[]>([]);
  const [status, setStatus] = useState<GameStatus>('playing');
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [nextPuzzleAt, setNextPuzzleAt] = useState<string | null>(null);
  const [current, setCurrent] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shakeRow, setShakeRow] = useState(-1);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: StateResponse = await res.json();
        setPuzzleNumber(data.puzzleNumber);
        setGuesses(data.guesses);
        setStatus(data.status);
        setStats(data.stats);
        setNextPuzzleAt(data.nextPuzzleAt);
      } catch (err) {
        console.error('Failed to load game state', err);
        setLoadError('Gagal memuat permainan. Coba lagi nanti.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const addLetter = useCallback(
    (letter: string) => {
      if (status !== 'playing' || submitting) return;
      setCurrent((prev) => (prev.length < WORD_LENGTH ? prev + letter.toLowerCase() : prev));
    },
    [status, submitting]
  );

  const deleteLetter = useCallback(() => {
    if (status !== 'playing' || submitting) return;
    setCurrent((prev) => prev.slice(0, -1));
  }, [status, submitting]);

  const submit = useCallback(async () => {
    if (status !== 'playing' || submitting) return;
    if (current.length < WORD_LENGTH) {
      showToast('Kurang huruf');
      setShakeRow(guesses.length);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/guess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: current }),
      });
      const data: GuessResponse = await res.json();
      if (!data.ok) {
        showToast(data.message);
        setShakeRow(guesses.length);
        return;
      }
      setGuesses((prev) => [...prev, data.guess]);
      setStatus(data.status);
      setStats(data.stats);
      setCurrent('');
    } catch (err) {
      console.error('Failed to submit guess', err);
      showToast('Gagal mengirim tebakan');
    } finally {
      setSubmitting(false);
    }
  }, [current, guesses.length, showToast, status, submitting]);

  // Physical keyboard support.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter') void submit();
      else if (e.key === 'Backspace') deleteLetter();
      else if (/^[a-zA-Z]$/.test(e.key)) addLetter(e.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addLetter, deleteLetter, submit]);

  // Clear the shake marker after the animation finishes.
  useEffect(() => {
    if (shakeRow < 0) return;
    const timer = window.setTimeout(() => setShakeRow(-1), 600);
    return () => window.clearTimeout(timer);
  }, [shakeRow]);

  const keyStates: KeyState = {};
  for (const { word, evaluation } of guesses) {
    for (let i = 0; i < word.length; i++) {
      const letter = word[i]!;
      const result = evaluation[i]!;
      const prev = keyStates[letter];
      if (prev === 'correct') continue;
      if (prev === 'present' && result === 'absent') continue;
      keyStates[letter] = result;
    }
  }

  return {
    loading,
    loadError,
    puzzleNumber,
    guesses,
    status,
    stats: stats ?? emptyStats,
    nextPuzzleAt,
    current,
    toast,
    submitting,
    shakeRow,
    keyStates,
    addLetter,
    deleteLetter,
    submit,
    dismissToast: () => setToast(null),
  };
};
