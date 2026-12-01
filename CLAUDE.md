# Portfolio site: notes for Claude

Static Astro site. The only data source is `data/portfolio.json`, produced by the pipeline in `scripts/`. See README.md for the flow.

- Never hand-edit `data/*.json`. Change `content/profile.json` or `content/overrides.json`, then run `npm run data`.
- Disciplines (ids `security systems networking software cloud ai data`) and their colors live in `src/lib/domains.js`. Both the Node scripts and the site import it.
- Lens pages are `src/pages/[lens].astro`. Client-side lens switching lives in `src/scripts/app.ts`. The hero canvas is `src/scripts/prism.ts`.
- Copy must stay factual: only claim what a repo's README supports. No hype words.
- Before saying a change works, run `npm run data && npx astro build`, then check it in the browser with `npm run dev`.
- Keep motion behind `prefers-reduced-motion` and keep the CSP in `render.yaml` valid: no inline scripts, and nothing loaded from third-party script hosts.
