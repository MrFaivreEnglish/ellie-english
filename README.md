# Ellie

Ellie is a revision app for English classes. Students use it alongside their lessons: vocabulary, grammar, pronunciation, XP and a weekly leaderboard, and battles to race the class.

## Setup

You need Node.js 18 or later and npm. For a quick look on a phone, use [Expo Go](https://expo.dev/go).

```bash
npm install
npm start          # scan the QR code with Expo Go
npm run android    # needs Android Studio
npm run web
```

## Checks

```bash
npm run check      # types, content, logic, build config and all tests
npm test           # tests only
```

## Content

- Vocabulary and grammar lessons are in `content/lessons` and `content/grammar`, chapters in the `*Chapters.ts` files.
- Ellie Studio (`npm run studio`) edits content live. `npm run promote` copies what was published in Studio into the code.
- See [docs/OWNER_CHEATSHEET.md](docs/OWNER_CHEATSHEET.md) and [docs/OWNER_ADVANCED.md](docs/OWNER_ADVANCED.md).

## Releasing

Phones get updates over the air:

```bash
npm run ota -- --message "What changed"
```

This also marks new and changed lessons with a badge.

Web (GitHub Pages):

```bash
npm run deploy         # the normal app
npm run deploy:test    # the test site, with teacher features on
```

For a local Android release build, give the signing values as environment variables:

```powershell
$env:ANDROID_KEYSTORE_PATH = "C:\path\to\upload-keystore.jks"
$env:ANDROID_KEYSTORE_PASSWORD = "..."
$env:ANDROID_KEY_ALIAS = "..."
$env:ANDROID_KEY_PASSWORD = "..."
```

## Supabase

Accounts, the leaderboard, Studio and battles run on Supabase. The SQL files in `supabase/migrations` are run by hand, in order, in the Supabase SQL editor. See [docs/supabase-accounts.md](docs/supabase-accounts.md).

## Folders

```
content/     lessons, grammar, chapters, pronunciation
features/    the app, one folder per part (battle, vocabulary, grammar, packs for Studio, ...)
studio/      Ellie Studio
supabase/    SQL migrations and edge functions
scripts/     content checks, promote, OTA badges, web builds
__tests__/   tests
```
