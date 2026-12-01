# Kata Hari Ini — Daily Indonesian Wordle for Reddit

**Kata Hari Ini** ("Today's Word") is a daily word-guessing game for Reddit, built
for the **Reddit's Game of the Day** hackathon (Devpost). Every day, every player
gets the same 5-letter Indonesian word to guess in 6 tries — Wordle-style, with
green / yellow / grey tiles, streaks, stats, and a shareable emoji grid.

- 🟩 **Green** — right letter, right spot
- 🟨 **Yellow** — right letter, wrong spot
- ⬜ **Grey** — letter not in the word

## How to play

1. Type a 5-letter Indonesian word (on-screen keyboard or your physical keyboard).
2. Press **ENTER**. Tiles flip to reveal colours.
3. You have **6 guesses**. Guess the word to win and keep your streak alive.
4. A new word arrives every day at **midnight UTC** — the same word for everyone.
5. Share your result: `Kata Hari Ini #N · X/6` + the emoji grid.

*How to play (EN): Guess the daily 5-letter Indonesian word in 6 tries. Green =
right letter, right spot. Yellow = right letter, wrong spot. Grey = not in the
word. A new word arrives every day at midnight UTC. Play every day to keep your
streak!*

## Daily word rule

The puzzle number is the count of UTC days since the Unix epoch
(`Math.floor(Date.UTC(y, m, d) / 86_400_000)`). The answer is
`ANSWERS[puzzleNumber % ANSWERS.length]`, so it is deterministic and identical
for every player on the same UTC day. **The answer is never sent to the client:**
the server only returns colours for guesses the player already submitted.
The answer logic and the word lists are server-only
(`src/server/core/answers.ts`, `src/server/core/words.ts`) — they are not
imported by any client code, so the client bundle contains no answer words.

## Word lists

- **ANSWERS — 1,100 words** (`src/server/core/words.ts`): common Indonesian words.
  Built from KBBI headwords intersected with an Indonesian subtitle frequency
  list, ranked by frequency, then manually cleaned: person/place names,
  country and religion names, day/month names, non-standard spellings, foreign
  words, and crude terms were removed. The first 50 words alphabetically were
  manually checked — all are common Indonesian words.
- **GUESSES — 9,018 words**: every 5-letter KBBI headword, plus 3 extremely
  common colloquial words players plausibly type (`anjay`, `nggak`, `woles`).

Sources (fetched 2026-11-29):

- KBBI headwords: <https://github.com/damzaky/kumpulan-kata-bahasa-indonesia-KBBI>
  (`list_1.0.0.txt`, 112,651 raw entries → 9,015 five-letter a–z words)
- Frequency ranking: <https://github.com/hermitdave/FrequencyWords>
  (`content/2018/id/id_full.txt`, OpenSubtitles-based Indonesian frequencies)

## Tech

- **Client:** React 19 + Tailwind CSS 4 + Vite (Devvit Web, `@devvit/web` 0.15.4)
- **Server:** Hono 4 + Node, Devvit Redis for per-user daily state and stats
- **Shared:** TypeScript 6, pure game logic in `src/shared/game.ts`
  (Wordle scoring, streaks, stats, share grid — no word lists, no answers)
- **Server-only:** answer derivation + guess validation in
  `src/server/core/answers.ts`, word lists in `src/server/core/words.ts`
- **Tests:** Node's built-in test runner (`npm run test:unit`)

## Project structure

```
src/
  shared/
    game.ts         # Wordle scoring, streaks, stats, share grid (no word lists)
    game.test.ts    # 12 unit tests (scoring, streaks, share grid, applyGuess)
    api.ts          # API response types
  server/
    index.ts        # Hono app: /api/* + /internal/*
    core/
      answers.ts    # answer derivation + guess validation (server-only)
      words.ts      # ANSWERS (1,100) + GUESSES (9,018) (server-only)
      store.ts      # Redis persistence (day state + lifetime stats)
      store.test.ts # 13 tests against an in-memory fake store
      post.ts       # daily post creation
    routes/
      api.ts        # GET /api/state, POST /api/guess
      menu.ts       # POST /internal/menu/post-create
  client/
    game.tsx        # board, keyboard, modals, share, countdown
    splash.tsx      # inline teaser (feed view)
    hooks/useGame.ts
    index.css       # Tailwind + flip/pop/shake animations
```

## API

- `GET /api/state` → `{ puzzleNumber, guesses[], status, stats, nextPuzzleAt }`
  (`guesses` carry server-computed colours; never the answer)
- `POST /api/guess { word }` → `{ ok, guess, status, guessesUsed, stats }`
  or `{ ok: false, message }` (`"Kurang huruf"`, `"Bukan kata"`, …)
- `POST /internal/menu/post-create` → creates the daily post (moderator menu)

State is stored per user per day in Redis:
`khi:day:{userId}:{puzzleNumber}` and `khi:stats:{userId}`. A finished day folds
into lifetime stats once; replaying cannot double-count. Streaks continue only
on consecutive UTC days.

## Install in a subreddit

1. Create the app at <https://developers.reddit.com/apps> (name: `kata-hari-ini`)
   or run `npx devvit new` with this template.
2. `npm install`
3. `npm run build` (also runs the Vite build for client + server)
4. `npm run deploy` — type-checks, lints, then `devvit upload`
5. `devvit install <your-subreddit>` and use the moderator menu
   **"Create a new post"** to publish the daily post.
6. (Optional) `npm run launch` → `devvit publish` for review.

## Development

```bash
npm install
npm run test:unit     # 25 unit tests (game logic + server store)
npm run test:types    # tsc --build
npm run lint          # eslint
npm run build         # vite build
npm run dev           # devvit playtest (needs Reddit login)
```

Note: relative imports in this repo use explicit `.ts` extensions (required by
the Node test runner's type stripping). To keep `tsc --build` happy with those,
`tools/tsconfig.base.json` sets `"allowImportingTsExtensions": true` and
`"emitDeclarationOnly": true` (verified: declarations-only output is fine —
Vite does the real bundling).

## Verification

See [VERIFICATION.md](./VERIFICATION.md): 25/25 unit tests, full strict
`tsc` clean, and a 15-check end-to-end HTTP run of the real Hono server
against a stubbed Devvit runtime (state, guesses, win/loss, stats, and a
no-answer-leak check). Browser playthrough with screenshots is pending the
`devvit login` / upload step, which needs a Reddit account (see
[SUBMISSION-DRAFT.md](./SUBMISSION-DRAFT.md)).

## License

BSD-3-Clause (template license). Word data: KBBI headwords (public word list);
game code and UI are original work — no copyrighted assets.
