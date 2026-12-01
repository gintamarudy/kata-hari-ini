# VERIFICATION — Kata Hari Ini

Date: 2026-11-29 WIB (VM date 2026-11-28 UTC). Status: **ALL GATES GREEN —
unit 26/26, types, lint, build, browser playthrough 17/17 PASS** (see §7).
Template approved by user 29 Nov ~01:11 WIB; scaffold/install/build/
playthrough completed by the follow-up agent the same night.

## 1. Unit tests — 26/26 PASS

Command (run from `staging/`, the same command the template's
`npm run test:unit` uses):

```
node --experimental-strip-types --no-warnings=ExperimentalWarning --test "src/**/*.test.ts"
```

- `src/shared/game.test.ts` — 13 tests (scoring, applyGuess, streaks, share grid):
  - Scoring incl. duplicates: `makam` vs `kamar` → present/correct/present/
    correct/absent (only one yellow for a single `m`); `bibit` vs `bibir` →
    green priority; `kakak` vs `sakit` → extra duplicates go grey.
  - `applyGuess`: wins on the correct word, loses after 6 wrong guesses.
  - Streaks: consecutive days grow the streak; a missed day resets it to 1;
    **a loss counts as played but resets the current streak to 0**
    (fixed 29 Nov, §7 — the old code kept streak 1 after a loss).
  - Share grid emoji rendering.
- `src/server/core/store.test.ts` — 13 tests against an in-memory fake Redis:
  fresh state, wrong guess stored + scored, invalid guess rejected + not
  stored, win folds into stats once (replay cannot double-count), new UTC day
  starts fresh while the streak continues, 6 wrong guesses → lost + played,
  plus daily-word selection and guess validation (moved here in the
  server-only split, §6).

Two test expectations were wrong on first run (my hand-computed cases, not
the implementation) and were corrected after re-deriving them by hand.

## 2. Typecheck — PASS (strict)

Full strict `tsc` (strict, `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`, `noUnusedLocals`, `noUnusedParameters`,
`moduleResolution: Bundler`, `jsx: react-jsx`) over **all** staged files,
with real `hono` 4.13.17 + `react` 19.3.1 types and minimal
`@devvit/web/*` stub declarations: **exit 0, zero errors**.

One real finding fixed along the way: `MAX_GUESSES` imported but unused in
`useGame.ts` (would have failed `noUnusedLocals`).

## 3. End-to-end API run — 15/15 PASS

The real staged Hono server was booted (via `src/server/index.ts`) with a
stubbed `@devvit/web/server` (in-memory Redis, fixed test user) and played
over HTTP. Harness: `verification/api-harness-run.ts`, full log:
`verification/api-check-log.txt`. Today's puzzle during the run: **#20785,
answer `tebal`** (common word — good sanity check of the answer list).

- `GET /api/state` → 200, playing, 0 guesses, correct puzzle number, empty
  stats, future `nextPuzzleAt`
- `POST /api/guess "zzzzz"` → 400 `"Bukan kata"`; `"rum"` → `"Kurang huruf"`;
  `"ZZZZZ"` → rejected after lowercasing
- Wrong valid guess scored exactly as the pure function predicts
- State reflects the submitted guess
- Correct guess → `won`; stats `played 1, wins 1, streak 1, distribution
  [0,1,0,0,0,0]`
- Guess after finish → 400 rejected
- **Answer never appears in any API response before the client guesses it**
  (the win response legitimately echoes the word the client just submitted)
- `POST /internal/menu/post-create` → 200 with navigation URL to the new post

## 4. Browser playthrough — 17/17 PASS (29 Nov ~01:50 WIB)

Harness: `verification/playthrough-server.mjs` (serves the BUILT client +
the real game API via `src/server/core/store.ts`, in-memory store) +
`verification/playthrough.mjs` (headless Brave via CDP, 390×844 viewport,
real typing through the on-screen keyboard). Full log:
`verification/playthrough-log.txt`. Screenshots in `verification/`:
`shot-01-board` (empty board), `shot-01b-howto` (Cara Main modal),
`shot-02-wrong` (wrong guess scored), `shot-03-win` (win modal),
`shot-04-share` (share → "Disalin! ✓"), `shot-05-loss` (loss modal).

Puzzle during the run: **#20785, answer `tebal`** (derived at runtime by the
harness, never hardcoded). WIN scenario: wrong guess `abadi` scored, then
`tebal` wins in 2 guesses, streak 🔥 1. LOSS scenario (fresh server): 6
wrong guesses (`abadi, abaka, abang, abano, abate, abawi`) → loss modal,
streak 🔥 0.

Checks passed (17): board loads with puzzle line · answer absent from page
text before guessing · how-to opens/closes · wrong guess scored + shown on
row 1 · streak 1 after win · win modal stats · share button present ·
**share text = `Kata Hari Ini #20785 · 2/6` + emoji grid** (read back from
the clipboard) · share text does NOT leak the answer · loss modal stats ·
loss modal does NOT reveal the answer · 6 rows scored · **streak resets to
0 after loss** · **zero page JS exceptions**.

Notes: Brave was not installed in the fresh VM image — reinstalled from
`~/workspace/brave/reinstall.sh` (Brave 158.1.100.58; VM rebooted once
mid-run, reinstall repeated). `/opt/meta-chromium/chrome` ("Muse Browser")
refuses to start standalone ("Hatch WebGL domain policy is required") — do
not use it for local testing. Two real bugs found by the playthrough are
documented in §7.

## 5. Deliberate design decisions (for the record)

- **The answer is never revealed, even after a loss.** The task's server spec
  says never send the answer to the client, so the loss modal says "try again
  tomorrow" without showing the word. This is stricter than Wordle; it can be
  relaxed later by returning the answer only when `status === 'lost'`.
- **Logged-out viewers get 401** on `/api/*` (`context.userId` is undefined
  for them); the client shows a load error instead of a broken board.
- **No debug hooks**: no `?debugAnswer`, no answer in any bundle (the client
  never imports `words.ts`).

## 6. FIXED 2026-11-29 — client bundle shipped the whole answer list

During the post-build bundle check I found that `dist/client/game.js`
(66,413 bytes) contained the full word lists as one dot-joined string —
all 1,100 ANSWERS + 9,018 GUESSES, including today's answer `tebal`.
`src/shared/game.ts` imported the lists, the client imported `WORD_LENGTH`
from it, and the template's `package.json` has no `"sideEffects": false`,
so Rollup kept the module. With the puzzle number shown in the UI
("Puzzle #20785") and the public derivation
`ANSWERS[puzzleNumber % ANSWERS.length]`, anyone could compute the answer
offline without guessing. The staging claim in §5 ("the client never imports
`words.ts`") was wrong for the built bundle — the API never sent the answer,
but the bundle did.

Fix (same day): split the answer logic server-only —
`src/server/core/answers.ts` (`answerForPuzzle`, `isValidGuess`,
`validateGuess`) + `src/server/core/words.ts` (moved from `src/shared/`);
`src/shared/game.ts` no longer imports any word list. Daily-word +
validation tests moved from `game.test.ts` to `store.test.ts` (totals
unchanged: 25/25). `staging/src/` was removed after applying (it predated
the split). Re-verified after rebuild: `dist/client/game.js` 12,305 bytes,
`tebal`/`abadi`/`pintu`/`GUESS_SET` all absent from both client bundles;
the lists remain only in `dist/server/index.cjs`, as intended. All gates
re-run green after the later fixes too (see §7): unit 26/26, `tsc --build`
exit 0, lint exit 0 (2 warnings), `vite build` success.

## 7. FIXED 2026-11-29 — two bugs found by the browser playthrough

**Bug A — Share button threw outside Reddit (unhandled promise rejection).**
Clicking "Bagikan Hasil" did nothing visible: `buildShareText()` in
`src/client/game.tsx` read `context.postId` from `@devvit/web/client`
*before* the try/catch, and `context` is `undefined` outside a Reddit post,
so the whole `share()` rejected and neither the "Disalin!" state nor the
manual-copy textarea ever appeared. Same unguarded read in
`splash.tsx` (`context.username` — would crash the inline feed view).
Fix: `context?.postId` / `context?.username`, plus a `safeToast()` wrapper
in `game.tsx` (swallows sync throws and floating rejections from Devvit's
`showToast`, which also needs a post context). Behaviour on Reddit is
unchanged — the post link is still appended when a postId exists. Verified:
share text read back from the clipboard,
`Kata Hari Ini #20785 · 2/6` + 🟨🟨⬜⬜⬜ / 🟩🟩🟩🟩🟩, no answer leak,
zero page exceptions.

**Bug B — Loss kept the streak at 1.** `applyFinishedDay()` in
`src/shared/game.ts` set `currentStreak = 1` on ANY finished day, including
a loss — the loss modal showed "Menang 0%" next to "Streak 1 / Terbaik 1".
Three tests enshrined this (`game.test.ts` ×2, `store.test.ts` ×1). Fix
(Wordle convention): a loss resets `currentStreak` to 0, `maxStreak`
unchanged; a win after a gap still starts at 1. Tests corrected + one added
("a loss counts as played but resets the streak to 0"; "a first-day loss
counts as played with a zero streak"). Verified in the playthrough: loss
modal + header both show 🔥 0.
