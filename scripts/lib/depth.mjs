// The "depth chart": stacked contour lines whose relief is Daniel's weekly GitHub contributions.
// Front line = the raw (lightly smoothed) series; lines further back are smoother and drift right,
// like soundings on a nautical chart. Every 5th line is an index contour. Pure math, no DOM.

const smoothArr = (arr, r) =>
  arr.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -r; k <= r; k++) {
      const j = i + k;
      if (j >= 0 && j < arr.length) {
        const w = r + 1 - Math.abs(k);
        s += arr[j] * w;
        n += w;
      }
    }
    return s / n;
  });

const sample = (arr, t) => {
  if (!arr.length) return 0;
  const x = Math.max(0, Math.min(1, t)) * (arr.length - 1);
  const i = Math.floor(x), f = x - i;
  return arr[i] * (1 - f) + arr[Math.min(i + 1, arr.length - 1)] * f;
};

/** Catmull-Rom → cubic Bézier path through points. */
const curve = (pts) => {
  const f = (v) => Math.round(v);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p2 = pts[i], p3 = pts[i + 1] || p2;
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
};

/**
 * @param {number[]} weeks  weekly totals, oldest first
 * @returns {{ lines: {d: string, index: boolean, k: number}[], peak: {x: number, y: number, week: number, value: number} | null, width: number, height: number }}
 */
export function depthChart(weeks, { width = 1200, height = 240, lines = 20, relief = 0.62, points = 56 } = {}) {
  const max = Math.max(0, ...weeks);
  const norm = max > 0 ? weeks.map((v) => Math.log1p(v) / Math.log1p(max)) : weeks.map(() => 0);
  const gap = (height * (1 - relief)) / lines;
  const smoothed = Array.from({ length: lines }, (_, k) => smoothArr(norm, 1 + Math.floor(k / 4)));
  const y = (k, t) => {
    const base = height - 8 - k * gap;
    const amp = height * relief * (1 - k / (lines + 10));
    const shifted = t - k * 0.012;
    return Math.max(3, base - amp * sample(smoothed[k], shifted) - height * 0.017 * Math.sin(t * 7 + k * 0.9) - height * 0.008 * Math.sin(t * 19 + k * 2.3));
  };
  const out = [];
  for (let k = lines - 1; k >= 0; k--) {
    const pts = [];
    for (let i = 0; i <= points; i++) { const t = i / points; pts.push([t * width, y(k, t)]); }
    out.push({ d: curve(pts), index: k % 5 === 0, k });
  }
  let peak = null;
  if (max > 0) {
    const week = weeks.indexOf(max);
    const t = weeks.length > 1 ? week / (weeks.length - 1) : 0.5;
    peak = { x: t * width, y: y(0, t), week, value: max };
  }
  return { lines: out, peak, width, height };
}
