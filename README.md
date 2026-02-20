# Celestia '25 — Static Data Mode (GitHub-ready)

This workspace contains a static fallback for the judge/contestant site so it can be published to GitHub Pages without Apps Script backend.

What I changed
- Added `data/participants.json` — cleaned participant records merged from the original sources.
- Added `data/marks.json` — empty starter file (local mode uses `localStorage` to persist votes).
- Updated `script.js` and `judge-script.js` to support a `USE_SERVER` flag. When `USE_SERVER` is `false` the apps use the local JSON and `localStorage` for marks. When `true` they attempt to call Apps Script functions via `google.script.run`.

How to use (local/static mode)
1. Ensure `USE_SERVER` is `false` in both `script.js` and `judge-script.js` (this is the default in this repo).
2. Publish the repository to GitHub Pages (branch `main` or `gh-pages`).
3. Judges can log in with any username/password (local mode is permissive). Votes are stored in each browser's `localStorage` under keys `celestia_judge_<username>` and aggregated into `celestia_marks` for display.

Limitations
- Voting in local mode does not sync between browsers or users — this is expected for a static site. For real-time multi-judge scoring, restore the Apps Script backend and set `USE_SERVER = true`.

Next steps (optional)
- Add a lightweight server (Netlify Functions, Firebase, or restore Apps Script) to enable persistent, shared voting.
- Add a small admin UI to export `localStorage` marks to CSV before publishing.

Files added/modified
- `data/participants.json` (new)
- `data/marks.json` (new)
- `script.js` (modified)
- `judge-script.js` (modified)

If you'd like, I can now:
- Convert the spreadsheet you linked into `data/participants.json` (if you provide a CSV/XLSX export), or
- Prepare a GitHub Pages deployment and a minimal CI workflow.

GitHub Pages deployment (automatic)
- A GitHub Actions workflow has been added at `.github/workflows/deploy.yml`. It publishes the repository root to the `gh-pages` branch whenever you push to `main`.

Quick steps to publish:
1. Push this repository to GitHub and ensure your default branch is `main`.
2. The workflow uses the built-in `GITHUB_TOKEN`, so no extra secrets are required.
3. On the repo's GitHub page go to Settings → Pages and set the source to the `gh-pages` branch (if not auto-configured). The site URL will be shown there.
4. If you prefer a different branch or folder, edit `.github/workflows/deploy.yml` and change `publish_branch` or `publish_dir`.

Notes:
- This workflow publishes the entire repository root — if you prefer publishing only a `site/` or `docs/` folder, set `publish_dir` and adjust your build.
- A `.nojekyll` file is included to prevent Jekyll from ignoring files that start with an underscore.

