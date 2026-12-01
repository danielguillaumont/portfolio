#!/usr/bin/env node
// Social preview images (1200×630 PNG) for the home page, each lens page and every project,
// so links on LinkedIn / résumés / Slack unfurl with on-brand art. SVG → PNG via sharp.
import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DOMAINS, DOMAIN_BY_ID } from '../src/lib/domains.js';

const root = new URL('../', import.meta.url);
const data = JSON.parse(await readFile(new URL('data/portfolio.json', root), 'utf8'));
const { profile } = data;
const host = new URL(process.env.SITE_URL || profile.site).host;
const W = 1200, H = 630;
const FONT = "Geist, 'Segoe UI', 'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wrap(text, max) {
  const words = String(text).split(/\s+/);
  const lines = [''];
  for (const w of words) {
    if ((lines.at(-1) + ' ' + w).trim().length > max) lines.push(w);
    else lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim();
  }
  return lines;
}

const frame = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="g" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(255,255,255,0.045)"/></pattern>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <linearGradient id="spec" x1="0" x2="1">${DOMAINS.map((d, i) => `<stop offset="${i / 6}" stop-color="${d.color}"/>`).join('')}</linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#06070a"/>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  ${inner}
  <rect x="0" y="${H - 6}" width="${W}" height="6" fill="url(#spec)"/>
</svg>`;

function prism(focus) {
  const cx = 820, cy = 300, s = 150, h = (s * Math.sqrt(3)) / 2;
  const A = [cx, cy - (h * 2) / 3], BL = [cx - s / 2, cy + h / 3], BR = [cx + s / 2, cy + h / 3];
  const E = [A[0] + (BL[0] - A[0]) * 0.58, A[1] + (BL[1] - A[1]) * 0.58];
  const rays = DOMAINS.map((d, i) => {
    const t = 0.36 + (0.42 * i) / 6;
    const X = [A[0] + (BR[0] - A[0]) * t, A[1] + (BR[1] - A[1]) * t];
    const Ty = 130 + i * 58;
    const on = !focus || focus === d.id;
    const a = on ? 1 : 0.18;
    return `<g filter="url(#glow)" opacity="${a}"><line x1="${X[0]}" y1="${X[1]}" x2="${W}" y2="${Ty}" stroke="${d.color}" stroke-width="${focus === d.id ? 4 : 2.2}"/></g>`;
  });
  return `<line x1="420" y1="520" x2="${E[0]}" y2="${E[1]}" stroke="white" stroke-opacity="0.85" stroke-width="2" filter="url(#glow)"/>
  ${rays.join('')}
  <path d="M${A} L${BR} L${BL} Z" fill="#0b0d12" fill-opacity="0.85" stroke="#eceef3" stroke-width="2.5" stroke-linejoin="round" filter="url(#glow)"/>`;
}

function waves(domains, slug) {
  let h = 2166136261;
  for (const c of slug) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507)) >>> 0) / 4294967296;
  return DOMAINS.filter((d) => (domains[d.id] ?? 0) >= 0.12)
    .map((d, gi) => {
      const w = domains[d.id];
      const lines = Math.max(1, Math.round(w * 7));
      const freq = 2 + gi * 0.5 + rand() * 2;
      const phase = rand() * Math.PI * 2;
      return Array.from({ length: lines }, (_, i) => {
        const t = lines === 1 ? 0 : i / (lines - 1) - 0.5;
        let p = '';
        for (let x = 0; x <= W; x += 5) {
          const y = 300 + t * 60 * w + Math.sin((x / W) * Math.PI * 2 * freq + phase + t) * (60 + w * 110) * (1 - Math.abs(t) * 0.5);
          p += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
        }
        return `<path d="${p}" fill="none" stroke="${d.color}" stroke-opacity="${(0.2 + 0.6 * w).toFixed(2)}" stroke-width="1.6"/>`;
      }).join('');
    })
    .join('');
}

const text = (x, y, size, content, { weight = 600, fill = '#eceef3', family = FONT, style = 'normal', ls = -0.03 } = {}) =>
  `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" font-style="${style}" fill="${fill}" letter-spacing="${size * ls}">${esc(content)}</text>`;

const outDir = new URL('public/', root);
await mkdir(new URL('og/', outDir), { recursive: true });
const jobs = [];

const home = (lens) => {
  const d = lens ? DOMAIN_BY_ID[lens] : null;
  const role = d ? d.role : 'Engineer across the full spectrum';
  const sub = d ? (data.lenses[lens]?.headline || d.blurb) : 'Security · Systems · Networking · Software · Cloud · AI · Data';
  return frame(`${prism(lens)}
    ${text(72, 118, 26, profile.name.toUpperCase(), { weight: 500, fill: '#9ba0ae', ls: 0.12 })}
    ${wrap(role, 18).map((l, i) => text(72, 230 + i * 84, 78, l, { fill: d ? d.color : '#eceef3' })).join('')}
    ${wrap(sub, 40).slice(0, 3).map((l, i) => text(72, 430 + i * 38, 28, l, { weight: 400, fill: '#9ba0ae', ls: -0.01 })).join('')}
    ${text(72, 585, 22, host + (lens ? `/${lens}` : ''), { weight: 500, fill: '#646a7a', ls: 0.02 })}`);
};
jobs.push(['og.png', home(null)]);
for (const d of DOMAINS) jobs.push([`og-${d.id}.png`, home(d.id)]);

for (const p of data.projects) {
  const d = DOMAIN_BY_ID[p.dominant];
  const svg = frame(`<g opacity="0.95">${waves(p.domains, p.slug)}</g>
    <rect width="${W}" height="${H}" fill="url(#fade)"/>
    <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#06070a" stop-opacity="0"/><stop offset="0.75" stop-color="#06070a" stop-opacity="0.8"/></linearGradient></defs>
    ${text(72, 110, 24, `${d.label.toUpperCase()} · ${String(p.kind).toUpperCase()}`, { weight: 500, fill: d.color, ls: 0.12 })}
    ${text(72, 380, p.title.length > 16 ? 88 : 116, p.title, { ls: -0.05 })}
    ${wrap(p.tagline, 52).slice(0, 2).map((l, i) => text(72, 450 + i * 40, 30, l, { weight: 400, fill: '#b8bcc8', ls: -0.01 })).join('')}
    ${text(72, 585, 22, `${host}/work/${p.slug}`, { weight: 500, fill: '#646a7a', ls: 0.02 })}`);
  jobs.push([`og/${p.slug}.png`, svg]);
}

await Promise.all(jobs.map(([file, svg]) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(fileURLToPath(new URL(file, outDir)))));
console.log(`Rendered ${jobs.length} social images.`);
