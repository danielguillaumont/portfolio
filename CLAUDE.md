# Portfolio site: notes for Claude

Static Astro site. The only data source is `data/portfolio.json`, produced by the pipeline in `scripts/`. See README.md for the flow.

- Never hand-edit `data/*.json`. Change `content/profile.json` or `content/overrides.json`, then run `npm run data`.
- Positioning: "Software engineer, security focus. I build tools, then benchmark them against the ones they replace." Every page leads with measured results, not adjectives.
- Role pages (`/security /software /networking /cloud /ai /data`) are defined in `src/lib/roles.js` and rendered by `src/pages/[role].astro`. Their copy lives in `content/profile.json` → `roles.<id>`.
- Discipline weights (`src/lib/domains.js`) are only used to rank projects for role pages. Never show them as percentages or shares on the site.
- Result figures come from `results` in `content/overrides.json` (or Claude enrichment). Every number must appear in that repo's README. Prefer a comparison against an existing tool; don't publish a figure that only looks good out of context.
- Design: "lab report". Paper, ink, one signal-orange accent (`--accent` for figures and marks; `--accent-ink` for small text). No other accent colors. Tokens are in `src/styles/global.css`.
- Copy must stay factual: only claim what a repo's README supports. No hype words.
- Before saying a change works, run `npm run build`, then check it in the browser with `npm run dev`.
- Keep motion behind `prefers-reduced-motion` and keep the CSP in `render.yaml` valid: no inline scripts, and nothing loaded from third-party script hosts.
