# Portfolio site: notes for Claude

Static Astro site. The only data source is `data/portfolio.json`, produced by the pipeline in `scripts/`. See README.md for the flow.

- Never hand-edit `data/*.json`. Change `content/profile.json` or `content/overrides.json`, then run `npm run data`.
- Positioning: "Software engineer, security focus. I build tools, then benchmark them against the ones they replace." Every page leads with measured results, not adjectives.
- Role pages (`/security /software /networking /cloud /ai /data`) are defined in `src/lib/roles.js` and rendered by `src/pages/[role].astro`. Their copy lives in `content/profile.json` → `roles.<id>`.
- Discipline weights (`src/lib/domains.js`) are only used to rank projects for role pages. Never show them as percentages or shares on the site.
- Result figures come from `results` in `content/overrides.json` (or Claude enrichment). Every number must appear in that repo's README. Prefer a comparison against an existing tool; don't publish a figure that only looks good out of context.
- Design: the "Cold Water" brand (the BC coast). Fog paper, deep-water ink, one buoy-orange accent (`--accent` for figures and marks; `--accent-ink` for small text). Kelp and Pacific are quiet support colours for labels, never decoration. Tokens are in `src/styles/global.css`; dark mode is "night water".
- Type: Archivo Expanded (display), Public Sans (body), IBM Plex Mono (labels and data).
- Brand marks (DG mark and seal) come from `scripts/lib/brand.mjs`. The logo, favicon and OG cards draw text as outlines from the static fonts in `scripts/fonts/` (via `scripts/lib/type.mjs`), so never rely on system fonts in generated images.
- Signature graphic: the depth chart (`scripts/lib/depth.mjs`, `src/components/DepthChart.astro`) draws contours from real weekly GitHub contributions. Keep it data-driven; don't replace it with decorative waves. No palms, script fonts, pastels or sunset gradients.
- Written copy is re-checked against each repo's current README on every build and dropped when it no longer matches (`scripts/lib/freshness.mjs`, `npm test`). Don't hard-code claims about a project in components: use `needs` as in `src/components/Method.astro`.
- Copy must stay factual: only claim what a repo's README supports. No hype words.
- Before saying a change works, run `npm run build`, then check it in the browser with `npm run dev`.
- Keep motion behind `prefers-reduced-motion` and keep the CSP in `render.yaml` valid: no inline scripts, and nothing loaded from third-party script hosts.
