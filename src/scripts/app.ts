// Site behaviour: scroll reveals (which also draw the result bars), relative times,
// the project index filters, copy-to-clipboard and the ⌘K search.
const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const json = <T,>(id: string): T | null => {
  const el = document.getElementById(id);
  return el ? (JSON.parse(el.textContent || 'null') as T) : null;
};

$$('[data-mod]').forEach((k) => (k.textContent = isMac ? '⌘ K' : 'Ctrl K'));

// ── relative times ────────────────────────────────────────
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

// ── reveal on scroll ──────────────────────────────────────
// Only elements below the fold are hidden first, so nothing visible on load ever flashes.
// Result figures use the same hook: their bars draw in when .pending is cleared.
if (!reduce && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.remove('pending');
        io.unobserve(e.target);
      }),
    { rootMargin: '0px 0px -6% 0px' },
  );
  $$('.reveal').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight * 0.94) return;
    el.classList.add('pending');
    io.observe(el);
  });
  // The hero figures are above the fold: draw their bars once on load.
  const heroFigs = $$('.figures .fig');
  heroFigs.forEach((f) => f.classList.add('pending'));
  requestAnimationFrame(() => requestAnimationFrame(() => heroFigs.forEach((f) => f.classList.remove('pending'))));
}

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

// ── project index: text filter + role chips ───────────────
const idx = $('[data-index]');
if (idx) {
  const input = $<HTMLInputElement>('[data-index-filter]');
  const empty = $('[data-index-empty]');
  const chips = $$<HTMLButtonElement>('[data-role-filter]');
  let role = '';
  const apply = () => {
    const words = (input?.value ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    $$('.idx-row', idx).forEach((r) => {
      const hit = words.every((w) => r.dataset.hay!.includes(w)) && (!role || r.dataset.roles!.split(' ').includes(role));
      r.hidden = !hit;
      if (hit) n++;
    });
    if (empty) empty.hidden = n > 0;
  };
  input?.addEventListener('input', apply);
  chips.forEach((c) =>
    c.addEventListener('click', () => {
      role = c.dataset.roleFilter ?? '';
      chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      apply();
    }),
  );
}

// ── ⌘K search ─────────────────────────────────────────────
type PaletteData = {
  projects: { slug: string; title: string; tagline: string }[];
  roles: { id: string; title: string }[];
  github: string;
  linkedin?: string;
  email?: string;
  resume?: string | null;
};
type Item = { group: string; title: string; sub?: string; keywords: string; run: () => void };

const pdata = json<PaletteData>('palette-data');
const dialog = $<HTMLDialogElement>('#palette');
const input = $<HTMLInputElement>('#palette-input');
const listEl = $('#palette-list');
if (pdata && dialog && input && listEl) {
  const go = (url: string) => (location.href = url);
  const close = () => dialog.close();
  const section = (id: string) => {
    const el = document.getElementById(id);
    if (el) (close(), el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }));
    else go(`/#${id}`);
  };

  const items: Item[] = [
    ...pdata.projects.map((p) => ({ group: 'Projects', title: p.title, sub: p.tagline, keywords: `${p.title} ${p.slug} ${p.tagline}`, run: () => go(`/work/${p.slug}`) })),
    ...pdata.roles.map((r) => ({ group: 'Role pages', title: r.title, sub: `/${r.id}`, keywords: `${r.title} ${r.id} role jobs`, run: () => go(`/${r.id}`) })),
    ...[
      ['work', 'Selected work'],
      ['method', 'How I work'],
      ['skills', 'Skills'],
      ['index', 'All projects'],
      ['about', 'About and contact'],
    ].map(([id, t]) => ({ group: 'Sections', title: t, keywords: `${t} ${id}`, run: () => section(id) })),
    ...(pdata.email ? [{ group: 'Contact', title: 'Copy email address', sub: pdata.email, keywords: 'email contact copy mail hire', run: () => (copy(pdata.email!, 'Email copied'), close()) }] : []),
    ...(pdata.resume ? [{ group: 'Contact', title: 'Download résumé', sub: 'PDF', keywords: 'resume cv pdf download', run: () => go(pdata.resume!) }] : []),
    ...(pdata.linkedin ? [{ group: 'Contact', title: 'LinkedIn', sub: 'opens in a new tab', keywords: 'linkedin contact', run: () => open(pdata.linkedin!, '_blank') }] : []),
    { group: 'Contact', title: 'GitHub', sub: pdata.github.replace('https://', ''), keywords: 'github code repos source', run: () => open(pdata.github, '_blank') },
  ];

  let shown: Item[] = [];
  let active = 0;

  function render() {
    const words = input!.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    shown = items.filter((it) => words.every((w) => it.keywords.toLowerCase().includes(w))).slice(0, 40);
    active = Math.min(active, Math.max(0, shown.length - 1));
    listEl!.innerHTML = '';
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
      const t = document.createElement('span');
      t.className = 'pal-title';
      t.textContent = it.title;
      const s = document.createElement('span');
      s.className = 'pal-sub';
      s.textContent = it.sub ?? '';
      li.append(t, s);
      li.addEventListener('click', () => it.run());
      li.addEventListener('pointermove', () => {
        if (active !== i) (active = i), highlight();
      });
      listEl!.append(li);
    });
    if (!shown.length) {
      const li = document.createElement('li');
      li.className = 'pal-empty';
      li.textContent = 'No matches. Try a project name, a language or a role.';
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
