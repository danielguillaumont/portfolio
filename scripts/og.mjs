#!/usr/bin/env node
// Brand assets rendered at build time (SVG → PNG via sharp):
//   - social preview cards (1200×630) for home, each role page and every project
//   - favicon.svg, favicon.ico and apple-touch-icon.png
// All text is converted to outlines (scripts/lib/type.mjs), so output doesn't depend on installed fonts.
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ROLES } from '../src/lib/roles.js';
import { textPath, measure } from './lib/type.mjs';
import { markSvg, sealSvg, COLORS as C, COORDS } from './lib/brand.mjs';
import { depthChart } from './lib/depth.mjs';

const root = new URL('../', import.meta.url);
const data = JSON.parse(await readFile(new URL('data/portfolio.json', root), 'utf8'));
const { profile, projects } = data;
const host = new URL(process.env.SITE_URL || profile.site).host;
const W = 1200, H = 630, PAD = 72;

/** Greedy word wrap by measured width. */
function wrap(text, face, size, maxW, ls = 0) {
  const lines = [''];
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    const next = (lines.at(-1) + ' ' + w).trim();
    if (lines.at(-1) && measure(next, face, size, ls) > maxW) lines.push(w);
    else lines[lines.length - 1] = next;
  }
  return lines;
}
const clip = (text, face, size, maxW) => {
  let s = String(text);
  while (s.length > 1 && measure(s, face, size) > maxW) s = s.slice(0, -2) + '…';
  return s;
};
const label = (x, y, s, fill = C.muted, anchor = 'start') => textPath(s.toUpperCase(), { face: 'monoMedium', size: 14, x, y, ls: 0.08, fill, anchor });

const embed = (svg, x, y, size) =>
  svg.replace(/^<svg[^>]*>/, `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 64 64">`);

const chart = depthChart(data.activity?.weeks ?? [], { width: W, height: 190, lines: 18 });
const chartSvg = (y0) =>
  `<g transform="translate(0 ${y0})">${chart.lines
    .map((l) => `<path d="${l.d}" fill="none" stroke="${l.index ? C.kelp : C.ink}" stroke-opacity="${l.index ? 0.32 : 0.1}" stroke-width="${l.index ? 1.6 : 1.1}"/>`)
    .join('')}${chart.peak ? `<line x1="${chart.peak.x.toFixed(1)}" y1="${chart.peak.y.toFixed(1)}" x2="${chart.peak.x.toFixed(1)}" y2="${chart.height}" stroke="${C.buoy}" stroke-width="1.5" stroke-dasharray="4 4" opacity=".7"/>` : ''}</g>`;

const frame = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.fog}"/>
  ${chartSvg(H - 64 - 190)}
  ${embed(markSvg({ ink: C.ink, paper: C.fog, accent: C.buoy }), PAD, 52, 56)}
  ${textPath(profile.name.toUpperCase(), { face: 'display', size: 21, x: PAD + 74, y: 78, ls: 0.01, fill: C.ink })}
  ${textPath('Software engineer · security focus', { face: 'mono', size: 15, x: PAD + 74, y: 101, fill: C.muted })}
  ${textPath(COORDS, { face: 'mono', size: 15, x: W - PAD, y: 78, anchor: 'end', fill: C.muted })}
  ${inner}
  <rect x="0" y="${H - 64}" width="${W}" height="64" fill="${C.ink}"/>
  ${textPath(host, { face: 'monoMedium', size: 16, x: PAD, y: H - 26, fill: C.fog })}
  ${textPath(`${profile.graduation} · ${profile.location}`, { face: 'mono', size: 16, x: W - PAD, y: H - 26, anchor: 'end', fill: '#b9c4c2' })}
</svg>`;

/** Result figure panel at (x, y), width w. */
function figure(x, y, w, project, r) {
  const h = r.bar ? 292 : 222;
  const valueSize = measure(r.value, 'display', 80) > w - 56 ? 60 : 80;
  const parts = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${C.card}" stroke="${C.rule}" stroke-width="1.5"/>`,
    label(x + 28, y + 40, clip(project.title, 'monoMedium', 14, w - 150)),
    label(x + w - 28, y + 40, 'Result', C.muted, 'end'),
    `<line x1="${x + 28}" y1="${y + 58}" x2="${x + w - 28}" y2="${y + 58}" stroke="${C.base}" stroke-dasharray="4 4"/>`,
    textPath(r.value, { face: 'display', size: valueSize, x: x + 26, y: y + 140, fill: C.buoy, ls: -0.02 }),
    ...wrap(r.label, 'sans', 20, w - 56).slice(0, 2).map((l, i) => textPath(l, { face: 'sans', size: 20, x: x + 28, y: y + 178 + i * 26, fill: C.ink })),
  ];
  if (r.bar) {
    const max = Math.max(r.bar.ours, r.bar.base) || 1;
    const tx = x + 170, tw = w - 28 - 70 - 170;
    const by = y + 232;
    [[project.title, r.bar.ours, C.buoy, r.value], [r.baseline?.label ?? 'baseline', r.bar.base, C.base, r.baseline?.value ?? '']].forEach(([name, v, color, val], i) => {
      const yy = by + i * 26;
      parts.push(
        textPath(clip(name, 'mono', 13, 132), { face: 'mono', size: 13, x: x + 28, y: yy + 10, fill: C.muted }),
        `<rect x="${tx}" y="${yy}" width="${tw}" height="10" rx="5" fill="#dde3e1"/>`,
        `<rect x="${tx}" y="${yy}" width="${Math.max(10, (tw * v) / max).toFixed(1)}" height="10" rx="5" fill="${color}"/>`,
        textPath(String(val), { face: 'monoMedium', size: 13, x: x + w - 28, y: yy + 10, anchor: 'end', fill: C.ink }),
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
  const leftW = fig ? 560 : W - PAD * 2;
  let size = 60;
  let titleLines = wrap(title, 'display', size, leftW, -0.015);
  if (titleLines.length > 2) { size = 48; titleLines = wrap(title, 'display', size, leftW, -0.015).slice(0, 3); }
  const top = 196;
  const lh = size * 1.08;
  const bodyTop = top + 30 + (titleLines.length - 1) * lh + 52;
  const inner = [
    `<circle cx="${PAD + 5}" cy="${top - 35}" r="5" fill="${C.buoy}"/>`,
    textPath(kicker.toUpperCase(), { face: 'monoMedium', size: 14, x: PAD + 18, y: top - 30, ls: 0.08, fill: C.kelp }),
    ...titleLines.map((l, i) => textPath(l, { face: 'display', size, x: PAD, y: top + 30 + i * lh, ls: -0.015, fill: C.ink })),
    ...lines.slice(0, 2).map((l, i) => textPath(l, { face: 'sans', size: 22, x: PAD, y: bodyTop + i * 31, fill: C.ink2 })),
    fig ? figure(W - PAD - 450, 140, 450, fig.p, fig.r) : '',
  ];
  return frame(inner.join('\n'));
}

const pub = new URL('public/', root);
await mkdir(new URL('og/', pub), { recursive: true });
const jobs = [];
const render = (file, svg) => jobs.push(sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(fileURLToPath(new URL(file, pub))));

const leftW = 560;
render('og.png', card({ kicker: 'Portfolio', title: profile.role.replace(/\.$/, ''), lines: wrap(profile.pitch, 'sans', 22, leftW), fig: bestFigure(null) }));
for (const r of ROLES) {
  const copy = data.roles?.[r.id] ?? {};
  render(`og-${r.id}.png`, card({ kicker: r.title, title: copy.headline || r.title, lines: [], fig: bestFigure(r.id) }));
}
for (const p of projects) {
  const fig = p.results?.[0] ? { p, r: p.results[0] } : null;
  render(`og/${p.slug}.png`, card({ kicker: `Case study · ${p.kind}`, title: p.title, lines: wrap(p.tagline, 'sans', 22, fig ? leftW : W - PAD * 2), fig }));
}

// Icons
const favicon = markSvg({ ink: C.ink, paper: C.fog, accent: C.buoyBright, size: 64 }).replace('class="mark" ', '');
await writeFile(new URL('favicon.svg', pub), favicon + '\n');
const png = (size, svg) => sharp(Buffer.from(svg), { density: 72 * (size / 64) * 4 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
const [ico32, touch] = await Promise.all([
  png(32, favicon),
  // Apple touch icon: full-bleed square (iOS rounds the corners itself).
  png(180, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${C.ink}"/>${embed(markSvg({ ink: C.ink, paper: C.fog, accent: C.buoyBright }), 4, 4, 56)}</svg>`),
]);
// favicon.ico holding one 32×32 PNG (valid in every browser that still asks for it).
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head.writeUInt8(32, 6); head.writeUInt8(32, 7); head.writeUInt8(0, 8); head.writeUInt8(0, 9);
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(ico32.length, 14); head.writeUInt32LE(22, 18);
await writeFile(new URL('favicon.ico', pub), Buffer.concat([head, ico32]));
await writeFile(new URL('apple-touch-icon.png', pub), touch);
// The seal as a standalone file (résumé header, LinkedIn banner, etc.).
await writeFile(new URL('seal.svg', pub), sealSvg({ ink: C.ink, paper: C.fog, accent: C.buoyBright, size: 512 }).replace('class="seal" ', '') + '\n');

await Promise.all(jobs);
console.log(`Rendered ${jobs.length} social images, favicon, touch icon and seal.`);
