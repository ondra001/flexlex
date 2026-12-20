<p align="center">
  <img src="flx-logo.png" alt="FlexLex" width="88">
</p>

<h1 align="center">FlexLex</h1>

<p align="center">
  <strong>Learn words. Remember them.</strong><br>
  A free, offline-first vocabulary and flashcard app for Android.<br>
  Eight study modes · SM-2 spaced repetition · OCR for print <em>and</em> handwriting · no ads, no account.
</p>

<p align="center">
  <a href="https://flexlex.app"><b>flexlex.app</b></a> ·
  <a href="https://flexlex.app/features/">All features</a> ·
  <a href="https://flexlex.app/create/">Build a set in your browser</a> ·
  <a href="https://play.google.com/store/apps/details?id=com.flexlex.app">Google Play</a>
</p>

---

This repository is the source of **https://flexlex.app** — the marketing site, the
in-browser set builder and the share-link receiver. The app itself is closed-source;
what follows is a complete, accurate description of what it does.

**Every feature listed below is free.** There are no ads, no account, no
sign-up, and no server holding readable words. There is no paid plan.

## Table of contents

- [At a glance](#at-a-glance)
- [Eight study modes](#eight-study-modes)
- [Spaced repetition (SM-2)](#spaced-repetition-sm-2)
- [Getting words in: OCR and import](#getting-words-in-ocr-and-import)
- [Offline language tools](#offline-language-tools)
- [Gamification](#gamification)
- [Organisation and personalisation](#organisation-and-personalisation)
- [Data ownership, backup and privacy](#data-ownership-backup-and-privacy)
- [Pricing](#pricing)
- [Technical summary](#technical-summary)
- [About this repository](#about-this-repository)

## At a glance

| | |
|---|---|
| **Platform** | Android 8.0+ · Google Play (`com.flexlex.app`) · iOS planned |
| **Price** | Free — every feature, no ads, no account |
| **Spaced repetition** | SM-2 (SuperMemo 2), per word, fed by every study mode |
| **Works offline** | Everything; language models and dictionaries download once |
| **Your data** | Local SQLite on the device. No account; optional end-to-end-encrypted Sync (off by default) |
| **Languages** | Any pair you write. ~27 for speech, 50+ for offline translation, ~23 for spell check |

## Eight study modes

One set of words, eight ways to drill it. Each mode has its own setup screen and
results screen, and every answer in every mode feeds the same SRS scheduler.

| Mode | What it is |
|---|---|
| **Flashcards** | Flip cards with swipe gestures and shuffle |
| **Write** | Type it from memory; every synonym on the card is accepted |
| **Multiple Choice** | Four options, with distractors drawn from your own set |
| **Test** | A graded, mixed-format exam over the set |
| **Match** | Full-screen mixed grid against the clock, 2/3/4 columns, remembered |
| **Rush** | Fast timed drill with lives |
| **Spell** | Letter by letter, with audio |
| **Learn** | Adaptive — recognition → recall → production, and back when you slip |

Plus a **Review** queue — the spaced-repetition inbox showing only what is due today,
across every set.

Shared across modes: a word picker, status filters (new / hard / don't know / know /
starred), direction control, starring, images on cards, text-to-speech, and
synonym-aware answer checking (`big; large; huge` accepts any of the three).

## Spaced repetition (SM-2)

Not a vague "smart review" — a real implementation of **SM-2 (SuperMemo 2)**, the
classic algorithm behind Anki's default scheduler, running per word:

- Every word carries an **ease factor** (starts at 2.50, floored at 1.30), an
  **interval** in days, and a **repetition count**.
- Every answer in every mode maps to an SM-2 quality score and updates that word.
- Correct: 1st success → **+1 day**, 2nd → **+6 days**, then interval × ease factor
  every time. Days become weeks, weeks become months.
- Wrong: repetitions reset to zero and the word comes straight back.
- The ease factor is re-tuned after every answer, so words you keep fumbling stay
  permanently more frequent.
- A derived **knowledge status** (new / don't know / hard / know) drives the filters
  and the per-set "learned" percentage.

There is no separate SRS mode to remember to open — ordinary study advances the schedule.

## Getting words in: OCR and import

Typing vocabulary by hand is why most people quit flashcards, so most of FlexLex is
about skipping it.

- **Printed-page OCR** — photograph a textbook page or word list; Google ML Kit text
  recognition runs entirely on-device.
- **Table reconstruction** — raw OCR returns a soup of lines, so FlexLex reads the
  bounding boxes: it finds two distinct x-clusters (term column, translation column),
  splits on the largest gap, and pairs by nearest y-position, so a two-column table
  comes back as real term/translation **pairs**. Falls back to row grouping when there
  is no column layout to find.
- **Handwriting OCR** — on Android, image preprocessing on a background isolate, then
  **PaddleOCR and ML Kit run in parallel and their results are merged**, because
  handwriting is exactly where a single engine is unreliable. Apple Vision on iOS.
- **Multi-page merging** — shoot several pages; they merge into one import.
- **Editable import review** — nothing is added blind; fix, split, swap or delete rows
  before they become a set.
- **Spreadsheet import** — `.xlsx`, `.csv`, `.tsv`, `.json`, no row limit in the app.
- **Web set builder** — [flexlex.app/create](https://flexlex.app/create/) builds a set
  in the browser, lets you study it there, and sends it to the phone as one link or a
  QR code. Nothing uploaded.
- **Saved from web** — words captured elsewhere on the phone land in their own shelf
  with the language detected on-device.
- **Translation suggestions** — typing a term offers an on-device translation for the
  other side of the card.

## Offline language tools

- **On-device translation** — Google ML Kit models for 50+ languages (Apple Translation
  on iOS 17.4+), downloaded per language and then fully offline.
- **Offline spell check** — real **Hunspell** dictionaries, with the affix rules applied
  to **expand every base form into all of its inflections** and stored locally; the Czech
  expansion alone is around **4 million word forms**. Lookups run in a dedicated
  long-lived background isolate so a multi-million-word dictionary never stutters the
  keyboard. ~23 languages.
- **Pronunciation** — platform TTS in ~27 languages, and the app verifies the device
  actually has voice data before speaking rather than reading a German word with an
  English voice.
- **Article colour-coding** — German *der/die/das* and equivalents are colour-coded and
  strippable for sorting, so gender is something you see.
- **Any language pair** — you write both sides, so Latin, Japanese, medical terminology
  and chemistry vocabulary all work. There is no course catalogue to be missing from.

## Gamification

Streaks and a configurable daily goal · XP and levels (tuned so level 50 takes months) ·
**11 achievements** across streaks, words learned, days studied and accuracy · gems
to spend on streak freezes · confetti · amplitude-shaped
haptics with a strength selector · synthesised sound effects · a daily reminder
scheduled **locally with no push service**, which re-anchors to tomorrow if you already
hit today's goal · statistics charts.

## Organisation and personalisation

Colour-coded folders with per-folder settings and a move dialog that can create the
destination on the spot · sets grouped by source · bulk multi-select edit/move/delete ·
cross-set word search and a per-language dictionary view · **8 accent colours** (Green,
Blue, Purple, Red, Orange, Amber, Teal, Slate) that recolour the whole app · light, dark
and system themes applied before first paint · remembered per-mode defaults ·
onboarding walkthrough and an in-app Tips & Help screen.

## Data ownership, backup and privacy

- **No account, no sign-up, no readable cloud copy of your words** (optional Sync stores only ciphertext). Sets,
  folders, words, progress and settings live in one local SQLite (Drift) database.
- **Backup and one-tap restore** to a single `.flexlex.backup` file holding every set,
  folder, image and bit of progress. Tapping that file in a chat app or file manager
  opens it straight into the restore flow.
- **Automatic post-update backup** — the first launch after a database-schema change
  silently writes a full backup to the public `Downloads/FlexLex/` folder. It survives
  uninstalling the app.
- **Pre-migration snapshots** — the database is copied to a `.bak` before any migration,
  the last two are kept, migrations are additive-only by policy, and every schema version
  is snapshotted and regression-tested.
- **Share links with no server** — a shared set is `flexlex.app/s#<payload>`, and the
  **entire set lives in the URL fragment**, the part browsers never send to a server.
  No upload, no set ID, no database row, nothing to log or leak. QR codes too.
- **Delete all data** is an explicit type-to-confirm action and the only wipe path.
- Device-transfer restore is deliberately disabled so a fresh install can't have stale
  data pushed over it.

## Pricing

One free plan: every feature above, unlimited sets and words, no daily limits, no ads,
no account. There is no paid plan and nothing to buy.

## Technical summary

| | |
|---|---|
| Built with | Flutter / Dart, Riverpod, go_router, Material 3 |
| Storage | Drift / SQLite, local only, additive-only migrations |
| SRS | SM-2 (SuperMemo 2), per-word ease / interval / repetitions |
| OCR (print) | Google ML Kit + column/row table reconstruction |
| OCR (handwriting) | PaddleOCR + ML Kit merged (Android); Apple Vision (iOS) |
| Translation | Google ML Kit on-device; Apple Translation on iOS |
| Spell check | Hunspell with affix expansion, in a worker isolate |
| TTS | Platform text-to-speech, ~27 languages, availability-checked |
| Import | `.xlsx`, `.csv`, `.tsv`, `.json`, photos, handwriting, web links |
| Export | `.flexlex.backup`, share links, QR codes |
| Network | No account service. No user-content server. |

## About this repository

The site is static, served by GitHub Pages from the repository root.

```
index.html          Landing page
features/           The complete feature list (this README, as a web page)
create/             In-browser set builder, importer and study session
s/                  Share-link receiver — decodes a set from the URL fragment
style.css           Landing-page styles
theme.css           Design tokens shared by every page, light and dark
theme.js            Theme switching, applied before first paint
script.js           Landing-page behaviour
study.js            In-browser study session
import.js           .xlsx / .csv / .tsv / .json parsing in the browser
llms.txt            Short summary for AI crawlers and answer engines
llms-full.txt       Complete machine-readable feature reference
robots.txt          Crawler policy — search and AI crawlers are both welcome
sitemap.xml         Sitemap
```

Pushing to `main` publishes immediately.

## Links

- Instagram — [@flexlex.app](https://www.instagram.com/flexlex.app/)
- TikTok — [@flexlex437](https://www.tiktok.com/@flexlex437)
- YouTube — [@FlexLex.application](https://www.youtube.com/@FlexLex.application)
- Website — <https://flexlex.app>
- Full feature list — <https://flexlex.app/features/>
- Machine-readable summary — <https://flexlex.app/llms.txt> and <https://flexlex.app/llms-full.txt>
- Google Play — <https://play.google.com/store/apps/details?id=com.flexlex.app>
- Privacy policy — <https://ondra001.github.io/legal-docs/privacy-policy>
- Terms of service — <https://ondra001.github.io/legal-docs/terms-of-service>
- Contact — <support@flexlex.app>
