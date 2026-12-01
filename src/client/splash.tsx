import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const TEASER: { letter: string; cls: string }[] = [
  { letter: 'R', cls: 'bg-[#538d4e] border-[#538d4e]' },
  { letter: 'U', cls: 'bg-[#b59f3b] border-[#b59f3b]' },
  { letter: 'M', cls: 'bg-[#787c7e] border-[#787c7e]' },
  { letter: 'A', cls: 'bg-[#538d4e] border-[#538d4e]' },
  { letter: 'H', cls: 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600' },
];

export const Splash = () => {
  return (
    <div className="flex relative flex-col justify-center items-center min-h-screen gap-4 bg-white dark:bg-gray-900 px-4">
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-center text-gray-900 dark:text-white">
          Kata Hari Ini
        </h1>
        <p className="text-base text-center text-gray-600 dark:text-gray-300">
          Tebak kata Bahasa Indonesia 5 huruf. Satu kata baru setiap hari, sama untuk semua
          pemain.
        </p>
        <p className="text-sm text-center text-gray-500 dark:text-gray-400">
          Guess the daily 5-letter Indonesian word — a new word every day.
        </p>
      </div>

      <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
        {TEASER.map((tile, i) => (
          <div
            key={i}
            className={`flex items-center justify-center w-11 h-11 text-xl font-bold uppercase border-2 ${tile.cls} ${
              i === 4 ? 'text-gray-900 dark:text-white' : 'text-white'
            }`}
          >
            {tile.letter}
          </div>
        ))}
      </div>
      <p className="text-xs text-center text-gray-500 dark:text-gray-400">
        🟩 benar · 🟨 ada, posisi salah · ⬜ tidak ada
      </p>

      <div className="flex items-center justify-center mt-2">
        <button
          className="flex items-center justify-center bg-[#d93900] text-white w-auto h-11 rounded-full cursor-pointer transition-colors px-6 font-bold hover:bg-[#c23300]"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          Main Sekarang
        </button>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {context?.username ? `Selamat bermain, u/${context.username}!` : 'Gratis, tanpa daftar tambahan.'}
      </p>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
