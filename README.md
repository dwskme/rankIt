# RankIt

RankIt helps you prioritize tasks scientifically by comparing them head-to-head with a live prioritization matrix.

## Features
- **Zero dependencies, no build step** — pure HTML, CSS, and vanilla ES modules.
- **Mobile-first & installable (PWA)** — big thumb-friendly tap cards, `localStorage` auto-save, and Add to Home Screen support.
- **Live Prioritization Matrix** — watch every matchup and score update in real time, with a one-tap Show/Hide toggle for clean mobile use.
- **Smart Tie-Breaking** — sorts by total wins, breaks ties by head-to-head winner, and clearly marks true circular ties.
- **4 Themes** — Minimal Light, Minimal Dark, Playful VS, and Swiss Editorial.
- **Fast Workflow** — Undo any pick, keyboard shortcuts (`1`/`2` or `←`/`→`, `Backspace`/`Z` to undo), and one-tap copy as plain text or Markdown.

## Run Locally
Because ES modules require HTTP(S), serve the folder with any static server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Run Tests
```bash
node rank.test.mjs
```
