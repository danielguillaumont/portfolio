# Daniel Guillaumont: portfolio

A self-updating portfolio with a **"Cold Water"** brand: fog, deep water and one buoy orange, with a DG seal set to Burnaby's coordinates and a depth chart drawn from real GitHub activity. It positions one engineer clearly: *software engineer, security focus; builds tools, then benchmarks them against the ones they replace.*

- **Result figures.** Every featured project leads with its measured number, a bar against the baseline it beat, and the source of that number (for example Argus vs AIDE, or Exploit Atlas vs EPSS).
- **Role pages.** `/security`, `/software`, `/networking`, `/cloud`, `/ai`, `/data` re-order the whole site for one kind of job: the headline, selected work, figures, skills and index all change. Put the matching link on each role-specific résumé.
- **Case studies** (problem, approach, outcome, evidence) for every featured project, plus the full README.
- **Low-maintenance content.** A GitHub Action re-syncs every public repo each morning, and new repos show up automatically with a tagline taken from their description or README. Case studies and result figures are written by hand in `content/overrides.json`. Claude enrichment can draft them automatically, but it is optional and off unless you add an API key (see [Optional: Claude enrichment](#optional-claude-enrichment)).
- **⌘K / Ctrl+K search** over projects, role pages and contact actions.
- **Depth chart** hero: contour lines whose relief is the last 12 months of GitHub contributions, rebuilt daily. Project cards without screenshots get a chart of that repo's own commits.
- Social preview cards for every page (text drawn as outlines, so they render the same on Render), favicon and touch icon, `public/seal.svg` for résumé headers, dark mode, view transitions, reduced-motion support, strict security headers, and no client framework.

## How it works

```
GitHub API ──► scripts/sync-github.mjs ──► data/github.json        (repos, commits, READMEs)
                                    │
Claude API ──► scripts/enrich.mjs ──┼──► data/enrichment.json     (optional; skipped without ANTHROPIC_API_KEY)
                                    │
content/*.json ─► scripts/build-data.mjs ──► data/portfolio.json  (the only file the site reads)
                                    │
               scripts/og.mjs ──► public/og*.png ──► astro build ──► dist/ ──► Render
```

Priority for every field is **`content/overrides.json` > Claude enrichment (if enabled) > README and keyword heuristics**, as long as the project's README still backs it.

### When a project changes

Written copy goes stale when a project is reworked, so every build re-checks it against the current README (`scripts/lib/freshness.mjs`). `data/copy-baseline.json` records which words and numbers the README backed when the copy was written. After that:

- **A number leaves the README:** the sentence, highlight or result figure that used it comes off the site.
- **The project is rewritten:** all of its old copy is dropped, and the page uses the introduction, problem and approach from the new README (labelled "From the README").
- **The GitHub description changes:** it replaces an older tagline.

Editing copy in `content/overrides.json` resets its baseline automatically. The build log and the GitHub Actions run summary list copy that is out of date. The checks are tested by `npm test`.

## Run it locally

```powershell
npm install
npm run refresh   # sync + enrich + data (enrich is skipped without an API key)
npm run dev       # http://localhost:4321
```

| Script | What it does |
| --- | --- |
| `npm run sync` | Pulls public, non-fork repos via `gh auth token` or `GITHUB_TOKEN` |
| `npm run enrich` | Optional. With `ANTHROPIC_API_KEY` set, Claude drafts copy for new or changed repos (`-- --force` regenerates everything). Without it, does nothing |
| `npm run data` | Merges everything into `data/portfolio.json` |
| `npm test` | Tests the check that drops outdated copy |
| `npm run build` | Merges the data, renders the OG images, then builds the static site |

## Customize

- **`content/profile.json`**: name, role line and pitch, contact, availability, education, certifications, the language list, the About text, and each role page's `headline`/`pitch` under `roles`. If `email` or `linkedin` is empty, the site hides those buttons.
- **`content/overrides.json`**: `hidden` repos, `featured` order for the home page (the first six become case-study rows), and per-project overrides (`title`, `tagline`, `summary`, `problem`, `approach`, `outcome`, `highlights`, `results`, `domains`, `skills`, `image`, `homepage`).
- **`results`** entries look like `{ "value": "#4", "label": "worst rank of 3 planted attacks", "baseline": { "value": "#260", "label": "AIDE 0.18.6" }, "bar": { "ours": 4, "base": 260, "better": "lower" }, "source": "Head-to-head on Ubuntu 24.04.5" }`. `baseline` and `bar` are optional. The first result is the headline figure.
- **Résumés**: drop `public/resume.pdf` in place and the buttons appear. For role-specific versions, add e.g. `"security": "/resume-security.pdf"` under `resumes`. Each role page links its own résumé and falls back to the default.

## Deploy (Render + GitHub Actions)

1. Push this folder to a new GitHub repo.
2. In Render, choose **New → Blueprint**, pick the repo, and it reads `render.yaml`: a static site with security headers and auto-deploy on push.
3. The **Refresh portfolio** workflow runs daily at 13:00 UTC. No secrets are required. It takes about a minute, well inside GitHub's free Actions minutes. If runs fail within seconds with a billing annotation, check the account's payment settings on GitHub; the code is not at fault.

The daily commit also keeps the repo active, so GitHub won't auto-disable the scheduled workflow.

### Optional: Claude enrichment

The site does not need an Anthropic API key. Without one, the enrich step is skipped. New repos then get a tagline from their description or README, and case studies are written in `content/overrides.json`.

To have Claude draft copy automatically instead, set the GitHub repo secret `ANTHROPIC_API_KEY` (billed per use by Anthropic). Then run **Actions → Refresh portfolio → Run workflow** once with *force_enrich* on. Overrides still win over anything Claude writes.
