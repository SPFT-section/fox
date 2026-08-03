---
description: Smoke-test the Fox app — every page returns 200, CSS is intact, and JS hooks are present — against the local Flask server.
agent: build
---

Run the Fox smoke test. The Flask server runs at http://127.0.0.1:8000 (started via `python3 app.py` in `/root/section`). Do the following and report a concise pass/fail table:

1. **Pages** — curl each of the 11 pages and assert HTTP 200:
   `index library login settings novel-detail reader rankings favorites history profile write` (each as `{name}.html`). List any that are not 200.
2. **CSS integrity** — fetch `assets/css/style.css` and assert balanced braces (equal `{` and `}`) and that the `--serif`, `--sans`, and `--mono` variables are present.
3. **Fonts** — assert every page still loads the Google Fonts link containing `Source+Serif+4` and `JetBrains+Mono`.
4. **JS hooks** — assert `index.html` still contains `genresBar`, `featuredWrap`, `recentGrid`, `spenders`, `adnotice`, `layout-main`, and `layout-side`.
5. **Server up** — if the server is not responding, tell the user how to start it (or start it detached and re-run the checks).

Do not modify any files unless a check fails and the fix is trivial (e.g. a broken relative path). Summarize failures with `file:line` where relevant.
