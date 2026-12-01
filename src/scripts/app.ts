// Site-wide behaviour: lens switching, reveal-on-scroll, spotlight cards, relative times,
// index filtering + hover preview, copy-to-clipboard and the ⌘K command palette.
const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const json = <T,>(id: string): T | null => {
  const el = document.getElementById(id);
  return el ? (JSON.parse(el.textContent || 'null') as T) : null;
};

// ── small things ──────────────────────────────────────────
$$('[data-mod]').forEach((k) => (k.textContent = isMac ? '⌘ K' : 'Ctrl K'));

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  if (s < 86400 * 365) return `${Math.round(s / (86400 * 30))}mo ago`;
  return `${(s / (86400 * 365)).toFixed(1)}y ago`;
}
const refreshTimes = () => $$<HTMLTimeElement>('time[data-ago]').forEach((t) => (t.textContent = ago(t.dateTime)));
refreshTimes();
setInterval(refreshTimes, 60_000);

const nav = $('.nav');
const onScroll = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  nav?.style.setProperty('--scroll', String(max > 0 ? scrollY / max : 0));
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();

if (!reduce && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))),
    { rootMargin: '0px 0px -8% 0px' },
  );
  $$('.reveal').forEach((el, i) => {
    (el as HTMLElement).style.transitionDelay = `${Math.min(i % 6, 5) * 40}ms`;
    io.observe(el);
  });
} else $$('.reveal').forEach((el) => el.classList.add('in'));

document.addEventListener(
  'pointermove',
  (e) => {
    const card = (e.target as Element).closest?.('.spot') as HTMLElement | null;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  },
  { passive: true },
);

// ── copy to clipboard ─────────────────────────────────────
function toast(msg: string) {
  let t = $('.site-toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'site-toast mono';
    t.setAttribute('role', 'status');
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t!.classList.remove('show'), 1800);
}
async function copy(text: string, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label}: ${text}`);
  } catch {
    location.href = `mailto:${text}`;
  }
}
$$('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy!, 'Email copied')));

// ── lenses (home pages only) ──────────────────────────────
type LensInfo = { role: string; headline: string; pitch: string; title: string; resume: string | null };
const lensData = json<{ lenses: Record<string, LensInfo>; indexOrder: Record<string, string[]> }>('lens-data');
const selData = json<{ selection: Record<string, string[]>; sizes: string[] }>('selection-data');
let lens = document.documentElement.dataset.lens || 'all';

function applyLens(next: string) {
  if (!lensData) return;
  lens = next;
  const info = lensData.lenses[next];
  document.documentElement.dataset.lens = next;
  document.title = info.title;
  $$('[data-lens-link]').forEach((a) => (a.dataset.lensLink === next ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));

  const readout = $('.readout');
  if (readout) {
    $('[data-lens-role]', readout)!.textContent = info.role;
    $('[data-lens-headline]', readout)!.textContent = info.headline;
    $('[data-lens-pitch]', readout)!.textContent = info.pitch;
    readout.classList.remove('swap');
    void readout.offsetWidth;
    readout.classList.add('swap');
  }
  if (info.resume) $$<HTMLAnchorElement>('[data-resume-link]').forEach((a) => (a.href = info.resume!));
  const note = $('[data-work-note]');
  if (note)
    note.textContent =
      next === 'all'
        ? 'A cross-section of the strongest work. Pick a lens above to re-rank everything for one discipline.'
        : `Re-ranked for ${$(`.lens-pill[data-lens-link="${next}"]`)?.textContent?.trim().toLowerCase()} work. The rest is still one click away.`;

  // bento: show this lens's picks in order, with sizes by position
  const bento = $('[data-bento]');
  if (bento && selData) {
    const picks = selData.selection[next] ?? [];
    const cards = $$('[data-slug]', bento);
    picks.forEach((slug, i) => {
      const c = cards.find((x) => x.dataset.slug === slug);
      if (!c) return;
      c.hidden = false;
      c.dataset.size = selData.sizes[i] ?? 'md';
      bento.append(c);
    });
    cards.filter((c) => !picks.includes(c.dataset.slug!)).forEach((c) => (c.hidden = true));
  }

  // index: re-rank, dim rows with little of this discipline
  const list = $('[data-idx]');
  if (list) {
    const order = lensData.indexOrder[next] ?? [];
    const rows = $$('.idx-row[data-slug]', list);
    order.forEach((slug, i) => {
      const r = rows.find((x) => x.dataset.slug === slug);
      if (!r) return;
      $('.idx-n', r)!.textContent = String(i + 1).padStart(2, '0');
      r.classList.toggle('dim', next !== 'all' && i >= Math.max(6, Math.ceil(order.length * 0.45)));
      list.append(r);
    });
  }
  document.dispatchEvent(new CustomEvent('lens:change', { detail: next }));
}

function setLens(next: string, push = true) {
  if (next === lens) return;
  const run = () => applyLens(next);
  const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
  if (vt && !reduce) vt.call(document, run);
  else run();
  if (push) history.pushState({ lens: next }, '', next === 'all' ? '/' : `/${next}`);
}

if (lensData) {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('[data-lens-link]') as HTMLElement | null;
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    setLens(a.dataset.lensLink!);
  });
  addEventListener('popstate', () => {
    const seg = location.pathname.replace(/\/$/, '').split('/').pop() || 'all';
    setLens(lensData.lenses[seg] ? seg : 'all', false);
  });
}

// ── index filter + hover preview ──────────────────────────
const idx = $('[data-idx]');
const filter = $<HTMLInputElement>('[data-idx-filter]');
if (idx && filter) {
  const count = $('[data-idx-count]');
  const empty = $('[data-idx-empty]');
  filter.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    $$('.idx-row[data-slug]', idx).forEach((r) => {
      const hit = q.every((w) => r.dataset.hay!.includes(w));
      r.hidden = !hit;
      if (hit) n++;
    });
    if (count) count.textContent = `${n} project${n === 1 ? '' : 's'}`;
    if (empty) empty.hidden = n > 0;
  });
  idx.addEventListener(
    'pointermove',
    (e) => {
      const x = Math.min(e.clientX + 28, innerWidth - 340);
      const y = Math.min(Math.max(e.clientY - 100, 80), innerHeight - 220);
      idx.style.setProperty('--px', `${x}px`);
      idx.style.setProperty('--py', `${y}px`);
    },
    { passive: true },
  );
}

// ── command palette ───────────────────────────────────────
type PaletteData = {
  projects: { slug: string; title: string; tagline: string; domain: string }[];
  lenses: { id: string; label: string; role: string; color: string }[];
  github: string;
  linkedin?: string;
  email?: string;
  resume?: string;
};
type Item = { group: string; title: string; sub?: string; color?: string; keywords: string; run: () => void };

const pdata = json<PaletteData>('palette-data');
const dialog = $<HTMLDialogElement>('#palette');
const input = $<HTMLInputElement>('#palette-input');
const listEl = $('#palette-list');
if (pdata && dialog && input && listEl) {
  const colorOf = Object.fromEntries(pdata.lenses.map((l) => [l.id, l.color]));
  const go = (url: string) => (location.href = url);
  const goLens = (id: string) => (lensData ? (setLens(id), close()) : go(id === 'all' ? '/' : `/${id}`));
  const section = (id: string) => (lensData ? (close(), document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })) : go(`/#${id}`));

  const items: Item[] = [
    ...[
      ['work', 'Selected work'],
      ['index', 'All projects'],
      ['spectrum', 'Spectrum breakdown'],
      ['instruments', 'Skills & toolkit'],
      ['signal', 'Activity & pipeline'],
      ['about', 'About & contact'],
    ].map(([id, t]) => ({ group: 'Go to', title: t, keywords: `${t} ${id}`, run: () => section(id) })),
    { group: 'View as', title: 'Full spectrum', sub: 'everything', keywords: 'all full spectrum reset', run: () => goLens('all') },
    ...pdata.lenses.map((l) => ({ group: 'View as', title: l.role, sub: l.label, color: l.color, keywords: `${l.label} ${l.role} lens ${l.id}`, run: () => goLens(l.id) })),
    ...pdata.projects.map((p) => ({ group: 'Projects', title: p.title, sub: p.tagline, color: colorOf[p.domain], keywords: `${p.title} ${p.slug} ${p.tagline}`, run: () => go(`/work/${p.slug}`) })),
    ...(pdata.email ? [{ group: 'Actions', title: 'Copy email address', sub: pdata.email, keywords: 'email contact copy mail', run: () => (copy(pdata.email!, 'Email copied'), close()) }] : []),
    ...(pdata.resume ? [{ group: 'Actions', title: 'Download résumé', sub: 'PDF', keywords: 'resume cv pdf download', run: () => go(pdata.resume!) }] : []),
    { group: 'Actions', title: 'Open GitHub profile', sub: pdata.github.replace('https://', ''), keywords: 'github code repos', run: () => open(pdata.github, '_blank') },
    ...(pdata.linkedin ? [{ group: 'Actions', title: 'Open LinkedIn', keywords: 'linkedin', run: () => open(pdata.linkedin!, '_blank') }] : []),
  ];

  // a few shell-ish easter eggs for the engineers
  const shell: Record<string, () => string> = {
    whoami: () => `<b>${document.querySelector('.brand-name')?.textContent}</b>\nengineer · security · systems · networks · software · cloud · ai · data`,
    help: () => 'commands: <b>whoami</b> · <b>ls</b> · <b>lens &lt;name&gt;</b> · <b>open &lt;project&gt;</b> · <b>sudo hire</b>',
    ls: () => pdata.projects.map((p) => p.slug).join('  '),
    'sudo hire': () => '[sudo] permission granted ✓\nScroll to contact, or press Esc and use "Copy email".',
  };

  let shown: Item[] = [];
  let active = 0;

  function render() {
    const raw = input!.value.trim();
    const q = raw.toLowerCase();
    listEl!.innerHTML = '';
    const lensCmd = q.match(/^lens\s+(\w+)/);
    const openCmd = q.match(/^open\s+(.+)/);
    if (shell[q] || lensCmd || openCmd) {
      const li = document.createElement('li');
      li.className = 'pal-term';
      if (shell[q]) li.innerHTML = shell[q]();
      else if (lensCmd) {
        const l = pdata!.lenses.find((x) => x.id.startsWith(lensCmd[1]) || x.label.toLowerCase().startsWith(lensCmd[1]));
        li.innerHTML = l ? `↵ switch lens → <b>${l.role}</b>` : 'lens: security · systems · networking · software · cloud · ai · data';
        shown = l ? [{ group: '', title: '', keywords: '', run: () => goLens(l.id) }] : [];
      } else if (openCmd) {
        const p = pdata!.projects.find((x) => x.slug.includes(openCmd[1]) || x.title.toLowerCase().includes(openCmd[1]));
        li.innerHTML = p ? `↵ open → <b>${p.title}</b>` : 'no such project — try <b>ls</b>';
        shown = p ? [{ group: '', title: '', keywords: '', run: () => go(`/work/${p.slug}`) }] : [];
      }
      if (shell[q]) shown = [];
      listEl!.append(li);
      active = 0;
      return;
    }
    const words = q.split(/\s+/).filter(Boolean);
    shown = items.filter((it) => words.every((w) => it.keywords.toLowerCase().includes(w))).slice(0, 40);
    active = Math.min(active, Math.max(0, shown.length - 1));
    let group = '';
    shown.forEach((it, i) => {
      if (it.group !== group) {
        group = it.group;
        const g = document.createElement('li');
        g.className = 'pal-group';
        g.textContent = group;
        g.setAttribute('role', 'presentation');
        listEl!.append(g);
      }
      const li = document.createElement('li');
      li.className = 'pal-item';
      li.id = `p-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.style.setProperty('--c', it.color ?? 'var(--muted)');
      li.innerHTML = `<span class="dot"></span><span class="pal-title"></span><span class="pal-sub"></span>`;
      li.querySelector('.pal-title')!.textContent = it.title;
      li.querySelector('.pal-sub')!.textContent = it.sub ?? '';
      li.addEventListener('click', () => it.run());
      li.addEventListener('pointermove', () => {
        if (active !== i) (active = i), highlight();
      });
      listEl!.append(li);
    });
    if (!shown.length) {
      const li = document.createElement('li');
      li.className = 'pal-term';
      li.innerHTML = 'Nothing found. Type <b>help</b> for commands.';
      listEl!.append(li);
    }
  }
  function highlight() {
    $$('.pal-item', listEl!).forEach((el) => el.setAttribute('aria-selected', String(el.id === `p-${active}`)));
    $(`#p-${active}`, listEl!)?.scrollIntoView({ block: 'nearest' });
    input!.setAttribute('aria-activedescendant', `p-${active}`);
  }
  function openPalette() {
    if (dialog!.open) return;
    input!.value = '';
    active = 0;
    render();
    dialog!.showModal();
    input!.focus();
  }
  function close() {
    dialog!.close();
  }

  input.addEventListener('input', () => ((active = 0), render()));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') (e.preventDefault(), (active = Math.min(active + 1, shown.length - 1)), highlight());
    else if (e.key === 'ArrowUp') (e.preventDefault(), (active = Math.max(active - 1, 0)), highlight());
    else if (e.key === 'Enter') (e.preventDefault(), shown[active]?.run());
  });
  dialog.addEventListener('click', (e) => e.target === dialog && close());
  $$('[data-palette-open]').forEach((b) => b.addEventListener('click', openPalette));
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || (e.target as HTMLElement).isContentEditable;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) (e.preventDefault(), dialog!.open ? close() : openPalette());
    else if (e.key === '/' && !typing && !dialog!.open) (e.preventDefault(), openPalette());
  });
}
