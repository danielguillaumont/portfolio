---
name: curate-portfolio
description: Curate the portfolio site's projects and copy. Use when the user wants to feature, hide, reorder or retitle a project, write or improve a case study, adjust which disciplines a project counts toward, add or fix a result figure, tune a role page headline/pitch, add a résumé, or refresh the site's data from GitHub.
---

# Curate the portfolio

All curation goes through two files. Never edit `data/*.json` by hand.

- `content/overrides.json` controls:
  - `hidden`: repo names to keep off the site.
  - `featured`: ordered repo names for the home page's "Selected work". The first two get the large tiles.
  - `projects.<repo-name>`: any of `title`, `tagline`, `summary`, `problem`, `approach`, `outcome`, `highlights[]`, `results[]`, `domains{security..data: 0–1}`, `skills[]`, `image`, `homepage`.
- `content/profile.json` controls name, contact, availability, certifications, education, résumé paths, the About text, and `roles.<id>.headline|pitch` for the role pages.

## Workflows

**Feature a project**: add it to `featured` at the requested position. If its copy is thin, read the repo's README with `gh api repos/<owner>/<repo>/readme -H "Accept: application/vnd.github.raw"` and write a case study override.

**Write a case study**: read the README and recent commits. Fill `problem` (1–2 sentences), `approach` (2–3 sentences on the key engineering decisions), `outcome` (only measured results the README states) and 3–5 `highlights` with concrete numbers. Show the user the draft before saving it.

**Add a result figure**: find a measured number in the README (benchmark, detection rate, test count, latency). Add it to `results` as `{value, label, baseline?, bar?, source}`. Prefer a comparison against an existing tool, copy numbers exactly, and never pick a number that reads badly without its label. The first result is the headline figure.

**Fix discipline credit**: set `domains` weights from 0 to 1. These only rank projects on role pages and are never displayed. Be honest, but give credit for real adjacent work: a FastAPI service also counts as software, and Terraform also counts as cloud.

**Refresh**: run `npm run refresh`, then `npx astro build`, then check the page with `npm run dev`.

After any change, run `npm run data` and confirm the build passes before reporting done.
