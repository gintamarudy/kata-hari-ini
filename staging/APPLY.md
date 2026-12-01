# APPLY — how to install the staged game onto the scaffolded template

> **COMPLETED 2026-11-29 ~01:30 WIB** (user approved processing the template
> 01:11 WIB). `staging/src/` was applied to `src/` and then removed — do not
> re-apply it (it predates the server-only answers split, §6 of
> VERIFICATION.md). This file is kept as the procedure record.

> Run these steps ONLY after the user approves processing the template
> directory (`template-check/` failed an execution-risk check on 2026-11-29;
> see `VERIFICATION.md` §4).

## 1. Scaffold the template into the project root

```bash
cd ~/workspace/reddit-game-of-the-day
# Move template files up (keeps template-check/.git out), then remove it:
shopt -s dotglob
mv template-check/* .
rmdir template-check
rm -rf .git          # template's .git, not ours
git init
```

## 2. Name the app

```bash
# devvit.json: replace "<% name %>" (2 places: "name" + menu description) with kata-hari-ini
# package.json: replace "name": "<% name %>" with "kata-hari-ini"
sed -i 's/<% name %>/kata-hari-ini/g' devvit.json package.json
```

## 3. Apply the staged game files (overwrite template placeholders)

```bash
cp -r staging/src/* src/
# This replaces: src/shared/api.ts, src/server/index.ts,
# src/server/routes/api.ts, src/server/routes/menu.ts,
# src/server/core/post.ts, src/client/game.tsx, src/client/splash.tsx,
# src/client/game.html, src/client/splash.html, src/client/index.css
# and adds: src/shared/words.ts, src/shared/game.ts, src/shared/game.test.ts,
# src/server/core/store.ts, src/server/core/store.test.ts,
# src/client/hooks/useGame.ts, src/client/global.ts
# Template files left untouched: src/server/routes/forms.ts,
# src/server/routes/triggers.ts, src/client/hooks/useCounter.ts (unused), public/snoo.png
```

## 4. tsconfig tweak (REQUIRED — see README "Development")

Relative imports in this repo use explicit `.ts` extensions (required by the
Node test runner's type stripping). Add to `tools/tsconfig.base.json`
`compilerOptions`:

```json
"allowImportingTsExtensions": true,
"emitDeclarationOnly": true
```

Verified in isolation: `composite + emitDeclarationOnly +
allowImportingTsExtensions` passes `tsc --build`. (Without it, `tsc --build`
fails with TS5097 on every `.ts` import.)

## 5. Clean up the template's example form (optional but recommended)

In `devvit.json`, remove the "Example form" menu item and the `"forms"` block
(the example form is not used by the game).

## 6. Install, verify, commit

```bash
npm install
npm run test:unit     # expect 25/25 PASS
npm run test:types    # expect exit 0
npm run lint          # expect exit 0 (not run during staging — needs node_modules)
npm run build         # expect success; dist/client + dist/server
git add -A && git commit -m "scaffold: kata-hari-ini template + game"
git commit -m "game: word lists, logic, server, client"  # split commits per stage as you go
```

## 7. Playthrough (needs the built client)

Serve `dist/client` behind a stub server implementing `GET /api/state` and
`POST /api/guess` (see `verification/api-harness-run.ts` for the contract),
then drive headless Brave through: initial board → wrong guess → win → loss →
share modal → streak display. Save screenshots in `verification/` and update
`VERIFICATION.md`.

## 8. Afterwards (needs the user — Reddit account)

`devvit login` → `npm run deploy` (`devvit upload`) → install in a subreddit →
daily post via moderator menu → `devvit publish` → demo post in a public
subreddit <200 members → Devpost submission (see `SUBMISSION-DRAFT.md`).
