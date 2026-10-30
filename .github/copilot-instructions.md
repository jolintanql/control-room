# Copilot instructions

This repository contains the current Mission Dashboard prototype as a buildless HTML/CSS/JavaScript app.

- Edit the runnable app in `dist/index.html`, `dist/js/`, `dist/css/`, and `dist/data/`. Media lives in `dist/assets/`.
- Run locally with `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`, then open http://localhost:8000.
- No npm install or framework build is required. Do not replace the application with a starter or port it to a framework unless requested.
- Preserve existing map, situation-picture, dashboard, annotation, profile and media behaviour when making focused changes.
- The login screen is temporarily bypassed via `requireLogin: false` in `dist/js/site-config.js`. This is a prototype setting, not production authentication.
- Operational records and media are sample scenario content. Browser edits and preferences are stored locally and are not committed automatically.
- Validate edited JavaScript with `node --check <file>` and inspect the affected view in a browser when available.
- The legacy handoff in `dist/README.md` describes an earlier design. Current executable files and the user's requested behaviour take precedence.
- Publishing changes to ChatGPT Sites and syncing this GitHub repository are separate operations.

Synced from published Mission Dashboard version 227, source commit `618288f22e2f414a4aeabc019489cce463fa9531`.
