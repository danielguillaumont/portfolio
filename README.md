# Full Spectrum: a self-updating portfolio

One site that shows work across **security, systems, networking, software, cloud, AI and data** without picking one, and keeps itself current.

- **Prism hero.** A white beam splits into seven discipline-colored rays that land on the lens buttons.
- **Lenses.** `/security`, `/systems`, `/networking`, `/software`, `/cloud`, `/ai`, `/data` re-rank the whole site for one role: the hero pitch, selected work, index order, skills and accent color all change. Put the matching link on each role-specific résumé.
- **Zero-maintenance content.** A GitHub Action re-syncs every public repo each morning. Claude rewrites the copy only for repos whose README changed. New repos show up automatically.
- **⌘K / Ctrl+K command palette** with a few shell easter eggs (`whoami`, `ls`, `lens ai`, `open atlas`, `sudo hire`).
- **Generative "spectral signature" art** for every project, derived from its discipline mix. It's deterministic and needs no screenshots.
- Social preview images for every page, view transitions, reduced-motion support, strict security headers, and no client framework.

## How it works

```
GitHub API ──► scripts/sync-github.mjs ──► data/github.json        (repos, commits, READMEs, contribution calendar)
                                    │
Claude API ──► scripts/enrich.mjs ──┼──► data/enrichment.json     (tagline, case study, discipline weights, skills; cached per README hash)
                                    │
content/*.json ─► scripts/build-data.mjs ──► data/portfolio.json  (the only file the site reads)
                                    │
               scripts/og.mjs ──► public/og*.png ──► astro build ──► dist/ ──► Render
```

Priority for every field is **`content/overrides.json` > Claude enrichment > keyword heuristics**. You always have the last word.

## Run it locally

```powershell
npm install
npm run refresh   # sync + enrich + data (enrich is skipped without an API key)
npm run dev       # http://localhost:4321
```

| Script | What it does |
| --- | --- |
| `npm run sync` | Pulls public, non-fork repos via `gh auth token` or `GITHUB_TOKEN` |
| `npm run enrich` | Claude writes or refreshes copy for new or changed repos. `-- --force` regenerates everything |
| `npm run data` | Merges everything into `data/portfolio.json` |
| `npm run build` | Merges the data, renders the OG images, then builds the static site |

## Customize

- **`content/profile.json`**: name, email, LinkedIn, location, availability, certifications, education, and lens headlines. If `email` or `linkedin` is empty, the site hides those buttons.
- **`content/overrides.json`**: `hidden` repos, `featured` order for the home page, and per-project overrides (`title`, `tagline`, `summary`, `problem`, `approach`, `outcome`, `highlights`, `domains`, `skills`, `image`, `homepage`).
- **Résumés**: drop `public/resume.pdf` in place and the buttons appear. For role-specific versions, add e.g. `"security": "/resume-security.pdf"` under `resumes`. Each lens page links its own résumé and falls back to the default.

## Deploy (Render + GitHub Actions)

1. Push this folder to a new GitHub repo.
2. In Render, choose **New → Blueprint**, pick the repo, and it reads `render.yaml`: a static site with security headers and auto-deploy on push.
3. Set the GitHub repo secret `ANTHROPIC_API_KEY` to turn on Claude copy. Without it, the pipeline still runs on the seed copy plus heuristics.
4. Optional: set `PORTFOLIO_GH_TOKEN`, a fine-grained read-only token, if you want private contributions counted in the heatmap.
5. Run **Actions → Refresh portfolio → Run workflow** once with *force_enrich* on. After that it runs daily at 13:00 UTC.

The daily commit also keeps the repo active, so GitHub won't auto-disable the scheduled workflow.
