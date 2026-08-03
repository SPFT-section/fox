---
name: fox-project
description: Conventions for the Fox light-novel site in /root/section (Flask + SQLite backend, vanilla JS multi-page frontend). Use when editing pages, assets/css, assets/js, or app.py, when adding a page or component, or when running/smoke-testing the app.
---

# Fox — project conventions

A light-novel reading/writing site. **Flask + SQLite backend, vanilla JS frontend, no framework, no build step.** Frontend must also work statically (localStorage fallback) for GitHub Pages.

## Layout

```
/root/section/
  app.py                 Flask server (port 8000) + JSON API + SQLite
  *.html                 11 pages, each self-contained
  assets/css/style.css   single stylesheet (design tokens + all components)
  assets/js/
    store.js             data layer: Fox db, SectAuth, SectFav, SectProg, SectSettings, SectApi
    ui.js                shared render/UI helpers: SectUI (esc, cover, card, renderBody), SectInitCommon, SectToast
    <page>.js            one controller per page (home, library, novel, reader, ...)
  assets/brand/          fox-symbol.svg (used), fox-favicon.svg (used); wordmark SVGs are unused
  section.db, uploads/   runtime data (gitignored)
```

## Script load order (every page, in this order)

```html
<script src="assets/js/store.js"></script>
<script src="assets/js/ui.js"></script>
<script src="assets/js/<page>.js"></script>
```

`store.js` must load before `ui.js` (ui depends on `window.Fox`, `SectFav`, `SectProg`, `SectSettings`). Each controller calls `window.SectInitCommon()` (wires auth chip + theme toggle) and runs page logic inside `window.Fox.ready.then(...)`.

## JS hook contract — do NOT rename

`.top-actions` is replaced wholesale by `renderAuth()` in `ui.js` (injects theme toggle, lang, login or Write/tickets/avatar/Logout). Other JS-wired selectors: `#genresBar`, `#featuredWrap`, `#recentGrid`, `#spenders`, `#adnotice`, `#dismissAd`, `.card-fav`, `.novel-card`, `.n-meta`, `.genre-tag`, `.section-head`. Keeping these names is required for the app to work.

## XSS safety

Every user-controlled string interpolated into HTML must pass through `U.esc()` (`SectUI.esc`). Never interpolate titles, descriptions, author names, or URL params raw. Chapter bodies are rendered by `SectUI.renderBody()` which escapes text and only allows `![alt](url)` image figures.

## Design system (minimal editorial, flat)

- Colors/typography come from CSS variables in `assets/css/style.css`: `--bg`, `--bg-secondary`, `--card`, `--text`, `--text-muted`, `--text-white`, `--accent`, `--border`, `--serif` (Source Serif 4), `--sans` (Inter), `--mono` (JetBrains Mono). Do not hardcode hex or fonts in page HTML.
- Headings are serif; UI/body sans; labels/meta uppercase mono. No glassmorphism — flat surfaces with hairline `--border` rules.
- Dark mode is default (`html[data-theme="light"]` overrides in CSS). The fox mark uses `filter: invert(1)` dark / `invert(0)` light.
- Google Fonts link (all pages): `Inter`, `JetBrains Mono`, `Source+Serif+4`. Font Awesome 6.5.1 CDN included.

## Backend (app.py)

- JSON API under `/api/*`; responses are `{ok: true/false}` with `error` on failure.
- Auth: hashed passwords (werkzeug), Flask sessions. `user_data` table holds per-user favorites/history/settings JSON.
- Novels/chapters: `novels` and `chapters` tables; chapter counts derive from `chapters`, never hardcoded.
- Never commit `section.db`, `uploads/`, or `__pycache__` (gitignored).

## Run & smoke test

```bash
cd /root/section && python3 app.py          # serves http://127.0.0.1:8000
```

Use the `/smoke` command (or curl the 11 pages + CSS) to verify the app after changes.
