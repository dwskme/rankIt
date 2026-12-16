# AGENTS.md — RankIt

## Architecture
Zero-dependency vanilla web app (`index.html`, `styles.css`, `rank.js`, `app.js`, `manifest.json`). No build step, no bundler, no framework. Opens directly or deploys to any static host.

- `rank.js` — Pure pairwise ranking logic (pair generation, scoring, head-to-head tie-breaking, export formatting). Works in both browser and Node (`node rank.test.mjs`).
- `app.js` — DOM wiring, `localStorage` persistence, theme switching, keyboard shortcuts, and live matrix rendering.
- `styles.css` — Mobile-first layout and theme tokens (`minimal-light`, `minimal-dark`, `playful`, `swiss`) via CSS custom properties.

## Engineering Rules (Ponytail)
- **Smallest complete change**: Solve the whole problem with the least new code. No frameworks, wrappers, or "for later" abstractions.
- **Platform first**: Use native HTML/CSS/JS APIs (`localStorage`, `navigator.clipboard`, CSS variables, `<details>`, semantic buttons).
- **Test non-trivial logic**: Any change to `rank.js` must pass `node rank.test.mjs`.
- **Mark real limits**: Document known shortcuts inline as `// shortcut: <limit>, <when to upgrade>`.
- **Never cut**: Input validation, accessibility (keyboard nav, focus states, ARIA labels, contrast), or data safety.

## Frontend & Design Rules
- **Mobile-first**: Minimum 44px touch targets, thumb-friendly primary actions, no horizontal page overflow (`matrix` scrolls inside its own container).
- **One primary action per screen**: Add tasks -> Compare two cards -> Read/copy ranked results. Keep the live matrix toggleable so phones stay uncluttered.
- **Theme via tokens only**: Never hardcode colors in component rules; always use `--bg`, `--surface`, `--text`, `--muted`, `--border`, `--accent`, `--accent-text`.
- **Fast feedback**: Instant state updates on tap/click, visible progress bar, undo always one tap away during comparisons.
