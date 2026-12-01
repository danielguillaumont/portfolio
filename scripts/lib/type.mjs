// Text → SVG outlines using the brand fonts in scripts/fonts (static instances of Archivo
// Expanded, Public Sans and IBM Plex Mono, all OFL). The logo, favicon and social cards are
// drawn as paths, so they look identical on any machine (Render's build box has none of these fonts).
import * as fontkit from 'fontkit';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Next to this file when run as a script; from the project root when Astro has bundled it.
const local = fileURLToPath(new URL('../fonts/', import.meta.url));
const dir = existsSync(join(local, 'archivo-expanded-800.ttf')) ? local : join(process.cwd(), 'scripts', 'fonts');
const FILES = {
  display: 'archivo-expanded-800.ttf',
  displayMedium: 'archivo-expanded-600.ttf',
  sans: 'public-sans-400.ttf',
  sansMedium: 'public-sans-500.ttf',
  mono: 'ibm-plex-mono-400.ttf',
  monoMedium: 'ibm-plex-mono-500.ttf',
};
const cache = new Map();
const font = (name) => {
  if (!cache.has(name)) cache.set(name, fontkit.openSync(join(dir, FILES[name])));
  return cache.get(name);
};

const n = (v) => +v.toFixed(1);

/** Width of `text` in px at `size`, with letter-spacing `ls` in em. */
export function measure(text, face = 'sans', size = 16, ls = 0) {
  const f = font(face);
  const run = f.layout(String(text));
  const scale = size / f.unitsPerEm;
  return run.positions.reduce((w, p) => w + p.xAdvance * scale + ls * size, 0) - (run.glyphs.length ? ls * size : 0);
}

/** One glyph run as path data, baseline at (x, y). */
function runPath(text, face, size, x, y, ls) {
  const f = font(face);
  const run = f.layout(String(text));
  const scale = size / f.unitsPerEm;
  let pen = 0;
  let d = '';
  run.glyphs.forEach((g, i) => {
    const pos = run.positions[i];
    const ox = x + (pen + pos.xOffset) * scale;
    const oy = y - pos.yOffset * scale;
    for (const c of g.path.commands) {
      const a = c.args;
      const P = (j) => `${n(ox + a[j] * scale)} ${n(oy - a[j + 1] * scale)}`;
      if (c.command === 'moveTo') d += `M${P(0)}`;
      else if (c.command === 'lineTo') d += `L${P(0)}`;
      else if (c.command === 'quadraticCurveTo') d += `Q${P(0)} ${P(2)}`;
      else if (c.command === 'bezierCurveTo') d += `C${P(0)} ${P(2)} ${P(4)}`;
      else if (c.command === 'closePath') d += 'Z';
    }
    pen += pos.xAdvance + (ls * size) / scale;
  });
  return d;
}

/**
 * `<path>` for a line of text.
 * @param {object} o  { face, size, x, y, anchor: 'start'|'middle'|'end', ls (em), fill, opacity, attrs }
 */
export function textPath(text, { face = 'sans', size = 16, x = 0, y = 0, anchor = 'start', ls = 0, fill = 'currentColor', opacity, attrs = '' } = {}) {
  const w = measure(text, face, size, ls);
  const sx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const d = runPath(text, face, size, sx, y, ls);
  return `<path d="${d}" fill="${fill}"${opacity != null ? ` opacity="${opacity}"` : ''}${attrs ? ' ' + attrs : ''}/>`;
}

/** Text set around a circle (clockwise, starting at `start` degrees from 12 o'clock), one path per glyph. */
export function ringText(text, { face = 'mono', size = 4, cx = 0, cy = 0, r = 20, start = 0, ls = 0, fill = 'currentColor' } = {}) {
  const f = font(face);
  const run = f.layout(String(text));
  const scale = size / f.unitsPerEm;
  let arc = 0;
  const out = [];
  run.glyphs.forEach((g, i) => {
    const adv = run.positions[i].xAdvance * scale;
    const mid = arc + adv / 2;
    const deg = start + (mid / r) * (180 / Math.PI);
    const d = runPath(String.fromCodePoint(...g.codePoints), face, size, -adv / 2, 0, 0);
    if (d) out.push(`<path d="${d}" transform="translate(${n(cx)} ${n(cy)}) rotate(${n(deg)}) translate(0 ${n(-r)})" fill="${fill}"/>`);
    arc += adv + ls * size;
  });
  return out.join('');
}
