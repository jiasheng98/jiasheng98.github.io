# jiasheng98.github.io

Portfolio / studio site. Next.js (App Router) + React + TypeScript + Tailwind CSS, exported as a static site to GitHub Pages.

## Develop

```sh
nvm use          # Node 24 (see .nvmrc)
npm install      # also installs the pre-commit hook
npm run dev      # http://localhost:3000
```

## Scripts

| Script            | What it does                                       |
| ----------------- | -------------------------------------------------- |
| `npm run dev`     | Local dev server                                   |
| `npm run build`   | Static export to `out/`                            |
| `npm run preview` | Serve `out/` locally to check the production build |
| `npm run check`   | Typecheck + lint + format check (what CI runs)     |
| `npm run format`  | Format everything with Prettier                    |

Commits run ESLint + Prettier on staged files (lint-staged via simple-git-hooks).

## Structure

```
src/
  app/          routes, layouts, global styles
  components/   UI components
  content/      case studies and other site copy
  lib/          site config and helpers
public/         static assets (images, fonts, PDFs)
```

## Deploy

Pushing to `main` runs `.github/workflows/site.yml`: check → build → deploy to GitHub Pages.
Pull requests run the check and build only.

Requires **Settings → Pages → Source: GitHub Actions** (instead of the old `gh-pages` branch).
