# SUBMISSION DRAFT — Kata Hari Ini (Reddit's Game of the Day 2026)

> DRAFT ONLY — nothing here has been submitted. Devpost submission, app
> upload/publish, and the demo post all still need a Reddit account +
> `devvit login` (see checklist at the bottom).

## Devpost description (English, draft)

**Kata Hari Ini — the daily Indonesian Wordle for Reddit.**

Every day, every Redditor gets the same 5-letter Indonesian word to guess in
6 tries. Green means the right letter in the right spot, yellow means the
right letter in the wrong spot, grey means the letter isn't in the word at
all. Guess it, keep your streak alive, and share your emoji grid with the
community.

Why Indonesian? Over 270 million people speak Bahasa Indonesia, yet Reddit has
no daily word game for them. *Kata Hari Ini* brings the whole Wordle ritual —
one shared word a day, friendly arguments in the comments, streaks worth
protecting — to Indonesian speakers and learners, in a clean, mobile-first
game that lives right inside a Reddit post.

**What makes it delightful**

- **One shared word a day** — the same puzzle for everyone, every UTC day,
  so the comments become the game: hints, groans, and grids.
- **Real Indonesian, done right** — 1,100 everyday answer words curated from
  KBBI (the official Indonesian dictionary) and frequency data, with 9,000+
  valid guesses. No names, no obscure dictionary ghosts.
- **Fair scoring** — duplicate letters are scored the correct Wordle way
  (greens first, then yellows from what's left), so `MAKAM` against `KAMAR`
  behaves exactly as players expect.
- **Streaks & stats that respect your time** — current/best streak, win rate,
  and a 1–6 guess distribution, stored per player in Redis and carried across
  devices.
- **Shareable in one tap** — the classic 🟩🟨⬜ grid plus your score and a link
  back to the post, copied to the clipboard.
- **Honest daily loop** — a live countdown to the next word at midnight UTC,
  and a new post every day from the moderator menu.

**How we built it**

React 19 + Tailwind on the front end, Hono + Devvit Redis on the back end,
TypeScript throughout. The answer is derived deterministically from the UTC
date and is never sent to the client — the server only returns colours for
guesses you already submitted. The game logic is covered by 26 unit tests
(daily-word selection, duplicate-letter scoring, streak rules, and the Redis
store) plus a 15-check end-to-end run of the real HTTP server and a 17-check
headless-browser playthrough (win + loss, share, no answer leak).

**What we learned**

Indonesian is wonderfully Wordle-friendly — five letters cover a huge share of
everyday vocabulary — but dictionary data needs curation: raw KBBI has 9,015
five-letter headwords, and only ~1,100 of them are words most Indonesians
would recognise on sight. Picking answers by real usage frequency, not
alphabetical order, is what makes the game feel fair.

## Submission checklist

- [ ] **App listing**: create app `kata-hari-ini` at
      https://developers.reddit.com/apps (name/slug is permanent)
- [ ] `devvit login` (Reddit account OAuth — needs the user, browser step)
- [x] Apply `staging/` onto the scaffolded template (see `staging/APPLY.md`)
      — done 29 Nov ~01:20 WIB
- [x] `npm install` → `npm run build` → `npm run test:types` → `npm run lint`
      — done, all green (unit 26/26, types exit 0, lint 0 errors, build OK)
- [x] Browser playthrough 17/17 PASS + screenshots in `verification/`
      — done 29 Nov ~01:50 WIB (see VERIFICATION.md §4, §7)
- [x] `npm run deploy` (`devvit upload`) — done 29 Nov 12:39, v0.0.1 installed to playtest subreddit r/kata_hari_ini_dev; `devvit publish` v0.0.2 submitted for review 29 Nov 12:38 — **APPROVED 1 Des ~04:30 WIB (email Reddit: "Aplikasimu kini dipublikasikan sebagai tidak terdaftar", kata-hari-ini@0.0.2)**
- [x] Install the app in a subreddit — **BERHASIL 1 Des 10:47 WIB: `devvit install` kata-hari-ini@0.0.2 ke r/kata_hari_ini_dev setelah login ulang (token baru 10:46); blokir Devvit 403 hilang.** Sisa: create the daily post via the moderator menu ("Create a new post").
- [ ] **Demo post**: postingan dibuat 1 Des 10:48 WIB — https://www.reddit.com/r/kata_hari_ini_dev/comments/1y9szbo/kata_hari_ini_20788_tebak_kata_bahasa_indonesia/ ("Kata Hari Ini #20788 — tebak kata Bahasa Indonesia hari ini!", penulis u/kata-hari-ini). MASALAH: r/kata_hari_ini_dev statusnya PRIVAT, bukan publik — link tidak bisa dilihat juri. Perlu diubah jadi publik (atau install di subreddit publik lain yang user moderasi) sebelum submit Devpost; link di Devpost submission.
- [ ] Devpost: paste the description above, link the app listing
      (`developers.reddit.com/apps/kata-hari-ini`), the GitHub/repo README,
      and the demo post
- [ ] (Optional) <1 min demo video of a full playthrough
- [ ] Submit before **9 Dec 2026 09:00 WIB**

## Prizes (per official rules §8)

Best Daily Game $15,000 · Best Ported Daily Game $6,000 · Honorable Mentions
$1,000 ×10 · Devvit Helpers $500 ×6 · Feedback $200 ×5. Total $35,000.
