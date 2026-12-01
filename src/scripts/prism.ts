// The hero prism: a white beam enters a glass prism and disperses into seven
// discipline-colored rays that land exactly on the lens buttons. Canvas 2D, no deps.
type Ray = { id: string; color: string; share: number };
type Pt = { x: number; y: number };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export function mountPrism() {
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  const canvas = hero?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  const anchor = hero?.querySelector<HTMLElement>('.prism-anchor');
  const dataEl = document.getElementById('prism-data');
  if (!hero || !canvas || !ctx || !anchor || !dataEl) return;

  const rays: Ray[] = JSON.parse(dataEl.textContent || '[]');
  const labels = rays.map((r) => hero.querySelector<HTMLElement>(`[data-ray="${r.id}"]`));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0;
  let center: Pt = { x: 0, y: 0 };
  let size = 120;
  let targets: Pt[] = [];
  let lens = document.documentElement.dataset.lens || 'all';
  let hover: string | null = null;
  const pointer = { x: 0.5, y: 0.5 };
  const smooth = { x: 0.5, y: 0.5 };
  const level: Record<string, number> = Object.fromEntries(rays.map((r) => [r.id, 0.6]));
  const photons = rays.map(() => Array.from({ length: 5 }, () => Math.random()));
  const beamPhotons = Array.from({ length: 7 }, () => Math.random());
  let boot = reduce ? 1 : 0;
  let running = false;
  let last = performance.now();

  function measure() {
    const hr = hero!.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = hr.width;
    H = hr.height;
    canvas!.width = Math.round(W * dpr);
    canvas!.height = Math.round(H * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const a = anchor!.getBoundingClientRect();
    center = { x: a.left - hr.left, y: a.top - hr.top };
    size = clamp(W * 0.1, 92, 150);
    targets = labels.map((el) => {
      if (!el) return { x: W, y: center.y };
      const b = el.getBoundingClientRect();
      return { x: b.left - hr.left + 2, y: b.top - hr.top + b.height / 2 };
    });
    if (reduce) draw(0);
  }

  function targetLevel(r: Ray) {
    const base = clamp(0.45 + (r.share / 100) * 2.2, 0.45, 1.05);
    let v = lens === 'all' ? base : lens === r.id ? 1.45 : 0.16;
    if (hover) v = hover === r.id ? 1.6 : v * 0.45;
    return v;
  }

  function line(a: Pt, b: Pt, color: string, width: number, alpha: number, fadeTo = alpha) {
    const g = ctx!.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(1, rgba(color, fadeTo));
    ctx!.strokeStyle = g;
    ctx!.lineWidth = width;
    ctx!.beginPath();
    ctx!.moveTo(a.x, a.y);
    ctx!.lineTo(b.x, b.y);
    ctx!.stroke();
  }

  function draw(dt: number) {
    smooth.x = lerp(smooth.x, pointer.x, 0.05);
    smooth.y = lerp(smooth.y, pointer.y, 0.05);
    if (!reduce) boot = Math.min(1, boot + dt / 2200);
    for (const r of rays) level[r.id] = reduce ? targetLevel(r) : lerp(level[r.id], targetLevel(r), 0.07);

    ctx!.clearRect(0, 0, W, H);
    ctx!.lineCap = 'round';

    const s = size;
    const h = (s * Math.sqrt(3)) / 2;
    const tilt = reduce ? 0 : (smooth.x - 0.5) * 0.1 + Math.sin(performance.now() / 5000) * 0.025;
    const rot = (x: number, y: number): Pt => {
      const dx = x - center.x, dy = y - center.y;
      return { x: center.x + dx * Math.cos(tilt) - dy * Math.sin(tilt), y: center.y + dx * Math.sin(tilt) + dy * Math.cos(tilt) };
    };
    const A = rot(center.x, center.y - (h * 2) / 3);
    const BL = rot(center.x - s / 2, center.y + h / 3);
    const BR = rot(center.x + s / 2, center.y + h / 3);
    const E = lerpPt(A, BL, 0.58);
    const S: Pt = { x: -40, y: center.y + Math.min(H * 0.22, 220) + (smooth.y - 0.5) * H * 0.22 };
    const exits = rays.map((_, i) => lerpPt(A, BR, 0.36 + (0.42 * i) / (rays.length - 1)));

    // ambient bloom behind the prism
    const bloom = ctx!.createRadialGradient(center.x, center.y, 0, center.x, center.y, s * 2.6);
    bloom.addColorStop(0, 'rgba(255,255,255,0.07)');
    bloom.addColorStop(1, 'rgba(255,255,255,0)');
    ctx!.fillStyle = bloom;
    ctx!.fillRect(center.x - s * 3, center.y - s * 3, s * 6, s * 6);

    ctx!.globalCompositeOperation = 'lighter';

    // incoming white beam (draws in first)
    const beamT = clamp(boot / 0.3, 0, 1);
    const beamEnd = lerpPt(S, E, beamT);
    line(S, beamEnd, '#ffffff', 14, 0, 0.05);
    line(S, beamEnd, '#ffffff', 4, 0.01, 0.22);
    line(S, beamEnd, '#ffffff', 1.4, 0.12, 0.95);
    if (!reduce) {
      for (let k = 0; k < beamPhotons.length; k++) {
        beamPhotons[k] = (beamPhotons[k] + dt / 2600) % 1;
        if (beamPhotons[k] > beamT) continue;
        const p = lerpPt(S, E, beamPhotons[k]);
        ctx!.fillStyle = 'rgba(255,255,255,0.7)';
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, 1.4, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    // dispersion fan inside the glass
    if (beamT >= 1) {
      const fan = ctx!.createLinearGradient(exits[0].x, exits[0].y, exits[exits.length - 1].x, exits[exits.length - 1].y);
      rays.forEach((r, i) => fan.addColorStop(i / (rays.length - 1), rgba(r.color, 0.22 * clamp((boot - 0.3) / 0.15, 0, 1))));
      ctx!.fillStyle = fan;
      ctx!.beginPath();
      ctx!.moveTo(E.x, E.y);
      ctx!.lineTo(exits[0].x, exits[0].y);
      ctx!.lineTo(exits[exits.length - 1].x, exits[exits.length - 1].y);
      ctx!.closePath();
      ctx!.fill();
    }

    // outgoing rays
    rays.forEach((r, i) => {
      const t = clamp((boot - 0.32 - i * 0.04) / 0.35, 0, 1);
      if (t <= 0) return;
      const X = exits[i];
      const T = targets[i] ?? { x: W, y: X.y };
      const end = lerpPt(X, T, t);
      const L = level[r.id];
      line(X, end, r.color, 16 * L, 0.035 * L, 0.02 * L);
      line(X, end, r.color, 5 * L, 0.12 * L, 0.06 * L);
      line(X, end, r.color, 1.3 + 0.5 * L, Math.min(1, 0.7 * L), Math.min(1, 0.32 * L));
      if (!reduce && t >= 1) {
        const ps = photons[i];
        for (let k = 0; k < ps.length; k++) {
          ps[k] = (ps[k] + (dt / 2400) * (0.7 + 0.15 * k)) % 1;
          if (k >= Math.round(2 + L * 3)) continue;
          const p = lerpPt(X, T, ps[k]);
          ctx!.fillStyle = rgba(r.color, Math.min(1, 0.85 * L));
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, 1.1 + 0.6 * L, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
      // landing flare at the label
      if (t >= 1) {
        const flare = ctx!.createRadialGradient(T.x, T.y, 0, T.x, T.y, 22 * L);
        flare.addColorStop(0, rgba(r.color, 0.35 * L));
        flare.addColorStop(1, rgba(r.color, 0));
        ctx!.fillStyle = flare;
        ctx!.fillRect(T.x - 30, T.y - 30, 60, 60);
      }
    });

    ctx!.globalCompositeOperation = 'source-over';

    // the glass prism
    const glass = ctx!.createLinearGradient(BL.x, BL.y, A.x, A.y);
    glass.addColorStop(0, 'rgba(255,255,255,0.05)');
    glass.addColorStop(0.6, 'rgba(255,255,255,0.015)');
    glass.addColorStop(1, 'rgba(255,255,255,0.09)');
    ctx!.fillStyle = glass;
    ctx!.beginPath();
    ctx!.moveTo(A.x, A.y);
    ctx!.lineTo(BR.x, BR.y);
    ctx!.lineTo(BL.x, BL.y);
    ctx!.closePath();
    ctx!.fill();
    ctx!.save();
    ctx!.shadowColor = 'rgba(255,255,255,0.55)';
    ctx!.shadowBlur = 18;
    ctx!.strokeStyle = 'rgba(236,238,243,0.9)';
    ctx!.lineWidth = 1.4;
    ctx!.lineJoin = 'round';
    ctx!.stroke();
    ctx!.restore();
    // inner edge highlight
    const inner = (p: Pt, k = 0.2) => lerpPt(p, center, k);
    ctx!.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx!.lineWidth = 1;
    ctx!.beginPath();
    ctx!.moveTo(inner(A).x, inner(A).y);
    ctx!.lineTo(inner(BL).x, inner(BL).y);
    ctx!.stroke();
  }

  function loop(now: number) {
    if (!running) return;
    const dt = Math.min(64, now - last);
    last = now;
    draw(dt);
    requestAnimationFrame(loop);
  }
  function start() {
    if (running || reduce) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }
  const stop = () => (running = false);

  measure();
  new ResizeObserver(measure).observe(hero);
  document.fonts?.ready.then(measure);
  window.addEventListener('load', measure);

  if (reduce) draw(0);
  else {
    new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop())).observe(hero);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      pointer.x = (e.clientX - r.left) / r.width;
      pointer.y = (e.clientY - r.top) / r.height;
    });
  }

  labels.forEach((el, i) => {
    if (!el) return;
    const on = () => { hover = rays[i].id; if (reduce) draw(0); };
    const off = () => { hover = null; if (reduce) draw(0); };
    el.addEventListener('pointerenter', on);
    el.addEventListener('pointerleave', off);
    el.addEventListener('focus', on);
    el.addEventListener('blur', off);
  });
  document.addEventListener('lens:change', (e) => {
    lens = (e as CustomEvent<string>).detail;
    if (reduce) draw(0);
  });
}
