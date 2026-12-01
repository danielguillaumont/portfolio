// The "Cold Water" brand marks, as SVG strings. One source for the site header and footer,
// the favicon and the social cards.
//   mark: deep-water disc, "DG", one swell line, a buoy-orange dot. Small sizes (favicon, nav).
//   seal: the same disc with name and Vancouver coordinates set around the rim. Large sizes.
import { textPath, ringText, measure } from './type.mjs';

export const COLORS = {
  fog: '#e4e8e6',
  card: '#f3f5f3',
  ink: '#13232b',
  ink2: '#2f3f47',
  muted: '#4b5a60',
  kelp: '#2c4a3b',
  pacific: '#1d4e6e',
  buoy: '#b8501e',
  buoyBright: '#e0662b',
  sea: '#7f9894',
  rule: '#c9d1cf',
  base: '#a9b4b6',
};
export const COORDS = '49.28°N 123.12°W';

const swell = (x0, y, seg, n) => {
  let d = `M${x0} ${y} q${seg / 2} ${-seg * 0.38} ${seg} 0`;
  for (let i = 1; i < n; i++) d += ` t${seg} 0`;
  return d;
};

/** Small mark. Colours default to the site's CSS tokens so it follows light/dark mode. */
export function markSvg({ size = 32, ink = 'var(--ink)', paper = 'var(--paper)', accent = 'var(--accent)', title = '' } = {}) {
  return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 64 64" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'} xmlns="http://www.w3.org/2000/svg">
<circle cx="32" cy="32" r="31" fill="${ink}"/>
${textPath('DG', { face: 'display', size: 23, x: 32.5, y: 38, anchor: 'middle', ls: -0.01, fill: paper })}
<path d="${swell(14, 48.5, 9, 4)}" fill="none" stroke="${paper}" stroke-opacity=".5" stroke-width="2.6" stroke-linecap="round"/>
<circle cx="32" cy="12.5" r="3.8" fill="${accent}"/>
</svg>`;
}

/** Full seal with the rim text. */
export function sealSvg({ size = 96, ink = 'var(--ink)', paper = 'var(--paper)', accent = 'var(--accent)', name = 'Daniel Guillaumont', place = 'Vancouver, BC', title = '' } = {}) {
  const rim = `${name} · ${COORDS} · ${place} · `.toUpperCase();
  const r = 24.4;
  const fontSize = 4.4;
  const natural = measure(rim, 'monoMedium', fontSize, 0);
  const ls = (2 * Math.PI * r - natural) / (rim.length * fontSize);
  // Centre the name over 12 o'clock.
  const nameArc = measure(name.toUpperCase(), 'monoMedium', fontSize, 0) + ls * fontSize * (name.length - 1);
  const start = -((nameArc / 2) / r) * (180 / Math.PI);
  return `<svg class="seal" width="${size}" height="${size}" viewBox="0 0 64 64" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'} xmlns="http://www.w3.org/2000/svg">
<circle cx="32" cy="32" r="31.5" fill="${ink}"/>
${ringText(rim, { face: 'monoMedium', size: fontSize, cx: 32, cy: 32, r, start, ls, fill: paper })}
<circle cx="32" cy="32" r="20.6" fill="none" stroke="${paper}" stroke-opacity=".45" stroke-width=".6"/>
${textPath('DG', { face: 'display', size: 14.5, x: 32.3, y: 35, anchor: 'middle', ls: -0.01, fill: paper })}
<path d="${swell(21.5, 40.5, 5.25, 4)}" fill="none" stroke="${paper}" stroke-width="1.15" stroke-linecap="round"/>
<path d="${swell(23, 44, 4.5, 4)}" fill="none" stroke="${paper}" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"/>
<path d="${swell(24.5, 47.5, 3.75, 4)}" fill="none" stroke="${paper}" stroke-opacity=".3" stroke-width="1" stroke-linecap="round"/>
<circle cx="32" cy="18.2" r="2.3" fill="${accent}"/>
</svg>`;
}
