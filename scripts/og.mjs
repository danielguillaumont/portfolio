#!/usr/bin/env node
// Social preview images (1200×630 PNG) for the home page, each role page and every project,
// so links on LinkedIn, résumés, email and Slack unfurl as a clean "lab report" card.
// SVG → PNG via sharp.
import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ROLES } from '../src/lib/roles.js';

const root = new URL('../', import.meta.url);
const data = JSON.parse(await readFile(new URL('data/portfolio.json', root), 'utf8'));
const { profile, projects } = data;
const host = new URL(process.env.SITE_URL || profile.site).host;
const W = 1200, H = 630, PAD = 72;
const C = { paper: '#f5f3ee', card: '#fbfaf7', ink: '#121212', ink2: '#3a3a3a', muted: '#6b675f', rule: '#d9d4ca', accent: '#e5481f', base: '#b9b2a4', grid: 'rgba(18,18,18,0.05)' };
const SANS = "Geist, 'Segoe UI', 'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif";
const MONO = "'Geist Mono', Consolas, 'DejaVu Sans Mono', monospace";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wrap(text, max) {
  const lines = [''];
  for (const w of String(text).split(/\s+/)) {
    if ((lines.at(-1) + ' ' + w).trim().length > max) lines.push(w);
    else lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim();
  }
  return lines;
}
const text = (x, y, size, content, { weight = 500, fill = C.ink, family = SANS, ls = -0.02, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" letter-spacing="${(size * ls).toFixed(2)}" text-anchor="${anchor}">${esc(content)}</text>`;
const label = (x, y, content, fill = C.muted) => text(x, y, 15, content.toUpperCase(), { family: MONO, ls: 0.08, fill, weight: 500 });

const frame = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="${C.grid}"/></pattern></defs>
  <rect width="${W}" height="${H}" fill="${C.paper}"/>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <rect x="${PAD}" y="56" width="44" height="44" rx="4" fill="${C.ink}"/>
  ${text(PAD + 20, 86, 19, 'DG', { weight: 700, fill: C.paper, anchor: 'middle', ls: -0.03 })}
  <rect x="${PAD + 35}" y="91" width="6" height="6" fill="${C.accent}"/>
  ${text(PAD + 62, 76, 21, profile.name, { weight: 600 })}
  ${text(PAD + 62, 98, 15, 'Software engineer · security focus', { family: MONO, fill: C.muted, ls: 0 })}
  ${inner}
  <line x1="${PAD}" y1="${H - 64}" x2="${W - PAD}" y2="${H - 64}" stroke="${C.ink}" stroke-width="1.5"/>
  ${text(PAD, H - 32, 16, host, { family: MONO, fill: C.ink2, ls: 0 })}
  ${text(W - PAD, H - 32, 16, `${profile.graduation} · ${profile.location}`, { family: MONO, fill: C.muted, ls: 0, anchor: 'end' })}
</svg>`;

/** A result figure panel at (x, y), width w: big orange number, label, optional bars vs baseline. */
function figure(x, y, w, project, r) {
  const parts = [
    `<rect x="${x}" y="${y}" width="${w}" height="${r.bar ? 300 : 230}" fill="${C.card}" stroke="${C.rule}"/>`,
    label(x + 28, y + 42, project.title),
    `<line x1="${x + 28}" y1="${y + 58}" x2="${x + w - 28}" y2="${y + 58}" stroke="${C.rule}"/>`,
    text(x + 28, y + 140, 84, r.value, { weight: 650, fill: C.accent, ls: -0.045 }),
    ...wrap(r.label, 30).slice(0, 2).map((l, i) => text(x + 28, y + 182 + i * 26, 21, l, { weight: 450 })),
  ];
  if (r.bar) {
    const max = Math.max(r.bar.ours, r.bar.base);
    const track = w - 56 - 120;
    const by = y + 236;
    [[project.title, r.bar.ours, C.accent, r.value], [r.baseline?.label ?? 'baseline', r.bar.base, C.base, r.baseline?.value ?? '']].forEach(([name, v, color, val], i) => {
      const yy = by + i * 26;
      parts.push(
        text(x + 28, yy + 9, 13, String(name).slice(0, 20), { family: MONO, fill: C.muted, ls: 0 }),
        `<rect x="${x + 178}" y="${yy}" width="${track - 90}" height="10" fill="#ece9e2"/>`,
        `<rect x="${x + 178}" y="${yy}" width="${Math.max(3, ((track - 90) * v) / max).toFixed(1)}" height="10" fill="${color}"/>`,
        text(x + w - 28, yy + 9, 13, val, { family: MONO, ls: 0, anchor: 'end' }),
      );
    });
  }
  return parts.join('\n');
}

const weightFor = (p, role) => (p.roles?.[role] ?? 0) * 1.8 + (p.featured ? 0.4 : 0);
const bestFigure = (role) => {
  const pool = projects.filter((p) => p.results?.length && (!role || (p.roles?.[role] ?? 0) >= 0.3));
  pool.sort((a, b) => (role ? weightFor(b, role) - weightFor(a, role) : (a.featuredRank ?? 99) - (b.featuredRank ?? 99)));
  return pool[0] ? { p: pool[0], r: pool[0].results[0] } : null;
};

function card({ kicker, title, lines, fig }) {
  const leftW = fig ? 600 : W - PAD * 2;
  const titleLines = wrap(title, fig ? 18 : 30).slice(0, 3);
  const size = titleLines.length > 2 ? 56 : 66;
  const top = 200;
  const inner = [
    label(PAD, top - 30, kicker, C.accent),
    ...titleLines.map((l, i) => text(PAD, top + 40 + i * (size * 1.04), size, l, { weight: 650, ls: -0.045 })),
    ...lines.slice(0, 3).map((l, i) => text(PAD, top + 40 + (titleLines.length - 1) * size * 1.04 + 56 + i * 32, 23, l, { fill: C.ink2, weight: 400, ls: -0.01 })),
    fig ? figure(W - PAD - 440, 150, 440, fig.p, fig.r) : '',
  ];
  void leftW;
  return frame(inner.join('\n'));
}

const outDir = new URL('public/', root);
await mkdir(new URL('og/', outDir), { recursive: true });
const jobs = [];
const render = (file, svg) => jobs.push(sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(fileURLToPath(new URL(file, outDir))));

render(
  'og.png',
  card({ kicker: 'Portfolio', title: profile.role.replace(/\.$/, ''), lines: wrap(profile.pitch, 40), fig: bestFigure(null) }),
);
for (const r of ROLES) {
  const copy = data.roles?.[r.id] ?? {};
  render(`og-${r.id}.png`, card({ kicker: `/${r.id} · ${r.title}`, title: copy.headline || r.title, lines: [], fig: bestFigure(r.id) }));
}
for (const p of projects) {
  const fig = p.results?.[0] ? { p, r: p.results[0] } : null;
  render(`og/${p.slug}.png`, card({ kicker: `Case study · ${p.kind}`, title: p.title, lines: wrap(p.tagline, fig ? 34 : 60), fig }));
}
await Promise.all(jobs);
console.log(`Rendered ${jobs.length} social images.`);
