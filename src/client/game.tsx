import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { context, showToast } from '@devvit/web/client';
import { useGame } from './hooks/useGame.ts';
import type { LetterResult } from '../shared/game.ts';
import { MAX_GUESSES, WORD_LENGTH, shareGrid } from '../shared/game.ts';
import type { ScoredGuess } from '../shared/api.ts';

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

const tileColor = (result: LetterResult | null, filled: boolean): string => {
  if (result === 'correct') return 'bg-[#538d4e] border-[#538d4e] text-white';
  if (result === 'present') return 'bg-[#b59f3b] border-[#b59f3b] text-white';
  if (result === 'absent') return 'bg-[#787c7e] border-[#787c7e] text-white';
  if (filled) return 'bg-white dark:bg-gray-900 border-gray-500 dark:border-gray-400 text-gray-900 dark:text-white';
  return 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white';
};

const keyColor = (result: LetterResult | undefined): string => {
  if (result === 'correct') return 'bg-[#538d4e] text-white';
  if (result === 'present') return 'bg-[#b59f3b] text-white';
  if (result === 'absent') return 'bg-[#787c7e] text-white';
  return 'bg-[#d3d6da] dark:bg-gray-600 text-gray-900 dark:text-white';
};

const useCountdown = (targetIso: string | null): string => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return useMemo(() => {
    if (!targetIso) return '';
    const diff = Math.max(0, new Date(targetIso).getTime() - now);
    const h = Math.floor(diff / 3_600_000);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    const s = Math.floor((diff % 60_000) / 1000);
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }, [now, targetIso]);
};

const BoardRow = ({
  guess,
  current,
  flip,
  shake,
}: {
  guess: ScoredGuess | null;
  current: string;
  flip: boolean;
  shake: boolean;
}) => {
  const letters = guess ? guess.word.split('') : current.padEnd(WORD_LENGTH, ' ').split('');
  return (
    <div className={`grid grid-cols-5 gap-1.5 ${shake ? 'row-shake' : ''}`}>
      {letters.map((letter, i) => {
        const result = guess ? guess.evaluation[i]! : null;
        const filled = letter !== ' ';
        return (
          <div
            key={i}
            className={`flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 text-2xl font-bold uppercase border-2 ${tileColor(result, filled)} ${flip ? 'tile-flip' : ''} ${!guess && filled ? 'tile-pop' : ''}`}
            style={flip ? { animationDelay: `${i * 0.12}s` } : undefined}
          >
            {letter === ' ' ? '' : letter}
          </div>
        );
      })}
    </div>
  );
};

const App = () => {
  const game = useGame();
  const [showHowTo, setShowHowTo] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareText, setShareText] = useState('');
  const countdown = useCountdown(game.nextPuzzleAt);

  // Open the result modal shortly after the final guess lands.
  useEffect(() => {
    if (game.status === 'playing') return;
    const timer = window.setTimeout(() => setShowResult(true), 1400);
    return () => window.clearTimeout(timer);
  }, [game.status]);

  const guessesUsed = game.guesses.length;
  const scoreLine =
    game.status === 'won'
      ? `${guessesUsed}/${MAX_GUESSES}`
      : game.status === 'lost'
        ? `✕/${MAX_GUESSES}`
        : null;

  const buildShareText = (): string => {
    const grid = shareGrid(game.guesses.map((g) => g.evaluation));
    // Outside Reddit there is no Devvit post context; the link is optional.
    const postId = context?.postId;
    const link = postId ? `\nhttps://www.reddit.com/comments/${postId}/` : '';
    return `Kata Hari Ini #${game.puzzleNumber ?? ''} · ${scoreLine ?? ''}\n${grid}${link}`;
  };

  // Devvit's toast needs a post context; outside Reddit it throws. The
  // in-app copy/fallback UI already covers that case, so swallow it here.
  const safeToast = (message: string) => {
    try {
      const result = showToast(message) as unknown;
      if (result instanceof Promise) result.catch(() => {});
    } catch {
      /* not running inside Reddit */
    }
  };

  const share = async () => {
    const text = buildShareText();
    setShareText(text);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      safeToast('Hasil disalin — bagikan di Reddit!');
    } catch {
      setCopied(false);
      safeToast('Salin teks di bawah ini secara manual');
    }
  };

  const winPct =
    game.stats.played > 0 ? Math.round((game.stats.wins / game.stats.played) * 100) : 0;
  const maxDist = Math.max(1, ...game.stats.distribution);

  if (game.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white dark:bg-gray-900">
        <p className="text-gray-600 dark:text-gray-300">Memuat Kata Hari Ini…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-white dark:bg-gray-900 px-3 py-3">
      <header className="flex w-full max-w-md items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-2">
        <button
          className="w-8 text-left text-xl font-bold text-gray-900 dark:text-white cursor-pointer"
          onClick={() => setShowHowTo(true)}
          aria-label="Cara main"
        >
          ?
        </button>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">
          Kata Hari Ini
        </h1>
        <div className="w-8 text-right text-sm font-semibold text-[#d93900]" title="Streak">
          🔥 {game.stats.currentStreak}
        </div>
      </header>

      {game.loadError ? (
        <p className="mt-8 text-center text-red-600">{game.loadError}</p>
      ) : (
        <>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Puzzle #{game.puzzleNumber} · 5 huruf · 6 kesempatan
          </p>

          <div className="mt-3 flex flex-col gap-1.5" role="grid" aria-label="Papan tebakan">
            {Array.from({ length: MAX_GUESSES }, (_, row) => (
              <BoardRow
                key={row}
                guess={row < game.guesses.length ? game.guesses[row]! : null}
                current={row === game.guesses.length && game.status === 'playing' ? game.current : ''}
                flip={row < game.guesses.length}
                shake={game.shakeRow === row}
              />
            ))}
          </div>

          {game.toast && (
            <div className="toast-in fixed top-16 left-1/2 z-50 rounded bg-gray-900 dark:bg-white px-4 py-2 text-sm font-semibold text-white dark:text-gray-900 shadow-lg">
              {game.toast}
            </div>
          )}

          <div className="mt-4 flex w-full max-w-md flex-col gap-1.5">
            {KEYBOARD_ROWS.map((row, rowIdx) => (
              <div key={row} className="flex justify-center gap-1.5">
                {rowIdx === 2 && (
                  <button
                    className="flex h-14 flex-1 items-center justify-center rounded bg-[#d3d6da] dark:bg-gray-600 text-xs font-bold text-gray-900 dark:text-white cursor-pointer"
                    onClick={() => void game.submit()}
                    disabled={game.status !== 'playing'}
                  >
                    ENTER
                  </button>
                )}
                {row.split('').map((letter) => (
                  <button
                    key={letter}
                    className={`flex h-14 flex-1 items-center justify-center rounded text-sm font-bold uppercase cursor-pointer ${keyColor(game.keyStates[letter])}`}
                    onClick={() => game.addLetter(letter)}
                    disabled={game.status !== 'playing'}
                  >
                    {letter}
                  </button>
                ))}
                {rowIdx === 2 && (
                  <button
                    className="flex h-14 flex-1 items-center justify-center rounded bg-[#d3d6da] dark:bg-gray-600 text-lg font-bold text-gray-900 dark:text-white cursor-pointer"
                    onClick={game.deleteLetter}
                    disabled={game.status !== 'playing'}
                    aria-label="Hapus"
                  >
                    ⌫
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
            <span>
              Dimainkan {game.stats.played} · Menang {winPct}%
            </span>
            {game.status !== 'playing' && countdown && <span>Kata baru: {countdown}</span>}
            {game.status !== 'playing' && (
              <button
                className="font-semibold text-[#d93900] cursor-pointer"
                onClick={() => setShowResult(true)}
              >
                Lihat hasil
              </button>
            )}
          </div>
        </>
      )}

      {showHowTo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="modal-in w-full max-w-sm rounded-lg bg-white dark:bg-gray-800 p-5 shadow-xl">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Cara Main</h2>
            <div className="mt-2 space-y-2 text-sm text-gray-700 dark:text-gray-200">
              <p>Tebak kata Bahasa Indonesia 5 huruf dalam 6 kesempatan.</p>
              <p>
                <span className="inline-block w-5 rounded bg-[#538d4e] text-center font-bold text-white">R</span>{' '}
                huruf benar di posisi benar.
              </p>
              <p>
                <span className="inline-block w-5 rounded bg-[#b59f3b] text-center font-bold text-white">U</span>{' '}
                huruf ada di kata, posisi berbeda.
              </p>
              <p>
                <span className="inline-block w-5 rounded bg-[#787c7e] text-center font-bold text-white">M</span>{' '}
                huruf tidak ada di kata.
              </p>
              <p>Kata baru setiap hari, sama untuk semua pemain. Main tiap hari untuk menjaga streak!</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                How to play (EN): Guess the daily 5-letter Indonesian word in 6 tries. Green =
                right letter, right spot. Yellow = right letter, wrong spot. Grey = not in the
                word. A new word arrives every day at midnight UTC.
              </p>
            </div>
            <button
              className="mt-4 w-full rounded-full bg-[#d93900] py-2 font-bold text-white cursor-pointer hover:bg-[#c23300]"
              onClick={() => setShowHowTo(false)}
            >
              Main
            </button>
          </div>
        </div>
      )}

      {showResult && game.status !== 'playing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="modal-in w-full max-w-sm rounded-lg bg-white dark:bg-gray-800 p-5 shadow-xl">
            <h2 className="text-center text-xl font-extrabold text-gray-900 dark:text-white">
              {game.status === 'won' ? 'Hebat! 🎉' : 'Belum berhasil 😢'}
            </h2>
            <p className="mt-1 text-center text-sm text-gray-600 dark:text-gray-300">
              {game.status === 'won'
                ? `Kamu menebak Kata Hari Ini #${game.puzzleNumber} dalam ${guessesUsed} tebakan.`
                : `Kata hari ini belum tertebak. Coba lagi besok!`}
            </p>

            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">{game.stats.played}</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">Main</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">{winPct}%</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">Menang</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">{game.stats.currentStreak}</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">Streak</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">{game.stats.maxStreak}</div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">Terbaik</div>
              </div>
            </div>

            <div className="mt-4 space-y-1">
              {game.stats.distribution.map((count, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="w-3 text-right text-gray-600 dark:text-gray-300">{i + 1}</span>
                  <div
                    className="flex h-5 min-w-5 items-center justify-end bg-[#538d4e] pr-1 font-bold text-white"
                    style={{ width: `${Math.max(7, (count / maxDist) * 100)}%` }}
                  >
                    {count}
                  </div>
                </div>
              ))}
            </div>

            {countdown && (
              <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-300">
                Kata baru dalam <span className="font-bold">{countdown}</span>
              </p>
            )}

            <button
              className="mt-4 w-full rounded-full bg-[#d93900] py-2 font-bold text-white cursor-pointer hover:bg-[#c23300]"
              onClick={() => void share()}
            >
              {copied ? 'Disalin! ✓' : 'Bagikan Hasil'}
            </button>
            {shareText && !copied && (
              <textarea
                readOnly
                value={shareText}
                rows={8}
                className="mt-2 w-full rounded border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 p-2 text-xs text-gray-900 dark:text-white"
                onFocus={(e) => e.target.select()}
              />
            )}
            <button
              className="mt-2 w-full rounded-full py-2 font-bold text-gray-700 dark:text-gray-200 cursor-pointer"
              onClick={() => setShowResult(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
