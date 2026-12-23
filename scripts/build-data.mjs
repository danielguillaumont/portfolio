#!/usr/bin/env node
// Step 3 of the pipeline: merge GitHub snapshot + Claude enrichment + hand overrides
// into data/portfolio.json, the single file the site renders from.
// Priority per field: overrides > enrichment > README text > heuristics.
// Written copy only counts while the README still backs it (see lib/freshness.mjs).
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { marked } from 'marked';
import { DOMAIN_IDS, heuristicDomains, dominant, round, canonicalSkills, classifySkill } from '../src/lib/domains.js';
import { ROLE_IDS, roleWeight } from '../src/lib/roles.js';
import { copyHash, freshCopy, takeBaseline, wordWeights } from './lib/freshness.mjs';
import { readmeCopy } from './lib/readme-copy.mjs';

const root = new URL('../', import.meta.url);
const read = async (p, fallback) => {
  try {
    return JSON.parse(await readFile(new URL(p, root), 'utf8'));
  } catch {
    if (fallback === undefined) throw new Error(`Missing ${p}`);
    return fallback;
  }
};

const snapshot = await read('data/github.json');
const enrichment = await read('data/enrichment.json', { repos: {} });
const overrides = await read('content/overrides.json', {});
const profile = await read('content/profile.json');
const oldBaselines = await read('data/copy-baseline.json', {});
const baselines = {};
const report = [];
const weight = wordWeights(snapshot.repos);

/** Written copy minus whatever the repo's README no longer supports. New or edited copy gets a new baseline. */
function checked(kind, copy, repo) {
  if (!copy) return {};
  const old = oldBaselines[repo.name]?.[kind];
  const baseline = old?.copy === copyHash(copy) ? old : takeBaseline(copy, repo);
  (baselines[repo.name] ??= {})[kind] = baseline;
  const res = freshCopy(copy, baseline, repo, weight);
  if (res.status !== 'current') report.push({ repo: repo.name, kind, ...res });
  return res.copy;
}

const hidden = new Set(overrides.hidden ?? []);
const featured = overrides.featured ?? [];
const now = Date.now();
const WEEK = 7 * 864e5;

const prettify = (name) =>
  name
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());

function renderReadme(md, repo) {
  if (!md.trim()) return '';
  const raw = `https://raw.githubusercontent.com/${snapshot.login}/${repo.name}/${repo.branch}/`;
  const blob = `${repo.url}/blob/${repo.branch}/`;
  const abs = (href, base) => (!href || /^(?:[a-z]+:|#|\/\/)/i.test(href) ? href : new URL(href.replace(/^\.\//, ''), base).href);
  let html = marked.parse(md, { gfm: true, async: false });
  html = html
    .replace(/<(script|style|iframe|object|embed|form)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed)[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(src|srcset)="([^"]+)"/gi, (_, a, v) => `${a}="${abs(v, raw)}" loading="lazy"`)
    .replace(/href="([^"]+)"/gi, (_, v) => `href="${abs(v, blob)}"`)
    .replace(/href="javascript:[^"]*"/gi, 'href="#"');
  return html;
}

// First real image in the README (skipping badges/shields/icons) becomes the project's preview.
function firstImage(html) {
  for (const m of html.matchAll(/<img[^>]+src="([^"]+)"[^>]*>/gi)) {
    const src = m[1];
    if (/shields\.io|badge|badgen|codecov|actions\/workflows|img\.shields|\/icons?\/|logo|banner|lockup/i.test(src)) continue;
    if (/width="(\d+)"/i.test(m[0]) && +m[0].match(/width="(\d+)"/i)[1] < 200) continue;
    return src;
  }
  return null;
}

function sparkline(commits, weeks = 26) {
  const bins = new Array(weeks).fill(0);
  for (const c of commits) {
    const age = Math.floor((now - new Date(c.date).getTime()) / WEEK);
    if (age >= 0 && age < weeks) bins[weeks - 1 - age]++;
  }
  return bins;
}

// Result figures: the measured numbers each project is judged by (shown big, with an optional baseline bar).
function cleanResults(list) {
  return (Array.isArray(list) ? list : [])
    .filter((r) => r && r.value && r.label)
    .slice(0, 3)
    .map((r) => ({
      value: String(r.value),
      label: String(r.label),
      baseline: r.baseline?.value ? { value: String(r.baseline.value), label: String(r.baseline.label ?? '') } : null,
      bar:
        r.bar && Number.isFinite(+r.bar.ours) && Number.isFinite(+r.bar.base) && +r.bar.base !== +r.bar.ours
          ? { ours: +r.bar.ours, base: +r.bar.base, better: r.bar.better === 'lower' ? 'lower' : 'higher' }
          : null,
      source: String(r.source ?? ''),
    }));
}

/** First summary line of a README (its opening blockquote or paragraph) as plain text, for repos with no description. */
function readmeLead(md = '') {
  const blocks = String(md).replace(/\r/g, '').split(/\n\s*\n/);
  for (const b of blocks) {
    const t = b.trim();
    // Skip headings, images, HTML, tables, code, lists and "Status:" notes.
    if (!t || /^(#|!\[|<|\||```|- |\* |\d+\. )/.test(t) || /^>\s*\*\*Status/i.test(t)) continue;
    const plain = t
      .replace(/^>\s?/gm, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain.length >= 20) return plain.length > 240 ? plain.slice(0, 237).replace(/\s+\S*$/, '') + '…' : plain;
  }
  return '';
}

const projects = [];
for (const repo of snapshot.repos) {
  if (hidden.has(repo.name)) continue;
  const ai = checked('enrichment', enrichment.repos[repo.name], repo);
  const ov = checked('override', overrides.projects?.[repo.name], repo);
  const written = ov.problem || ov.approach || ai.problem || ai.approach;
  const rd = readmeCopy(repo.readme);
  const heur = heuristicDomains(repo);
  const domains = Object.fromEntries(
    DOMAIN_IDS.map((id) => [id, round(Math.min(1, Math.max(0, ov.domains?.[id] ?? ai.domains?.[id] ?? heur[id])))]),
  );
  const dom = dominant(domains);
  const rawSkills = ov.skills ?? ai.skills ?? repo.topics.slice(0, 10);
  const skills = [];
  for (const s of rawSkills) {
    const name = typeof s === 'string' ? s : s.name;
    for (const n of canonicalSkills(name)) {
      if (skills.some((x) => x.name.toLowerCase() === n.toLowerCase())) continue;
      skills.push({ name: n, domain: classifySkill(n, typeof s === 'string' ? dom : s.domain) });
    }
  }
  const rank = featured.indexOf(repo.name);
  const fallback = repo.description || readmeLead(repo.readme);
  const readmeHtml = renderReadme(repo.readme, repo);
  projects.push({
    slug: repo.name.toLowerCase(),
    name: repo.name,
    title: ov.title ?? ai.title ?? prettify(repo.name),
    tagline: ov.tagline ?? ai.tagline ?? fallback,
    summary: ov.summary ?? ai.summary ?? rd.summary ?? fallback,
    problem: ov.problem ?? ai.problem ?? rd.problem ?? '',
    approach: ov.approach ?? ai.approach ?? rd.approach ?? '',
    outcome: ov.outcome ?? ai.outcome ?? '',
    highlights: ov.highlights ?? ai.highlights ?? [],
    results: cleanResults(ov.results ?? ai.results ?? []),
    copyFrom: written ? 'written' : 'readme',
    kind: ov.kind ?? ai.kind ?? 'tool',
    status: ov.status ?? ai.status ?? (repo.commits.lastYear > 20 ? 'active' : 'stable'),
    domains,
    roles: Object.fromEntries(ROLE_IDS.map((id) => [id, round(roleWeight(domains, id))])),
    dominant: dom,
    skills,
    featured: rank >= 0,
    featuredRank: rank >= 0 ? rank : null,
    url: repo.url,
    homepage: ov.homepage ?? repo.homepage,
    socialImage: repo.socialImage,
    image: ov.image ?? firstImage(readmeHtml) ?? repo.socialImage,
    stars: repo.stars,
    forks: repo.forks,
    archived: repo.archived,
    createdAt: repo.createdAt,
    pushedAt: repo.pushedAt,
    languages: repo.languages,
    topics: repo.topics,
    release: repo.release,
    commits: { total: repo.commits.total, lastYear: repo.commits.lastYear },
    recentCommits: repo.commits.recent.slice(0, 8),
    sparkline: sparkline(repo.commits.recent),
    readmeHtml,
    aiModel: ai.model ?? null,
  });
}

projects.sort((a, b) => new Date(b.pushedAt) - new Date(a.pushedAt));

// --- Aggregates -----------------------------------------------------------
const skillMap = new Map();
for (const p of projects) {
  for (const s of p.skills) {
    const key = s.name.toLowerCase();
    const entry = skillMap.get(key) ?? { name: s.name, domains: {}, projects: [] };
    entry.domains[s.domain] = (entry.domains[s.domain] ?? 0) + 1;
    if (!entry.projects.includes(p.slug)) entry.projects.push(p.slug);
    skillMap.set(key, entry);
  }
}
const skills = [...skillMap.values()]
  .map((s) => ({ name: s.name, domain: Object.entries(s.domains).sort((a, b) => b[1] - a[1])[0][0], projects: s.projects }))
  .sort((a, b) => b.projects.length - a.projects.length || a.name.localeCompare(b.name));

const langTotals = {};
for (const p of projects) for (const l of p.languages) langTotals[l.name] = { color: l.color, share: (langTotals[l.name]?.share ?? 0) + l.share };
const languages = Object.entries(langTotals)
  .map(([name, v]) => ({ name, color: v.color, projects: projects.filter((p) => p.languages.some((l) => l.name === name && l.share > 0.05)).length, weight: round(v.share, 3) }))
  .sort((a, b) => b.weight - a.weight);

const roles = Object.fromEntries(
  ROLE_IDS.map((id) => [id, { headline: profile.roles?.[id]?.headline ?? '', pitch: profile.roles?.[id]?.pitch ?? '' }]),
);

// Weekly contribution totals for the hero depth chart (oldest first).
const days = snapshot.contributions?.days ?? [];
const weeks = [];
for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7).reduce((sum, d) => sum + d[1], 0));
const activity = { from: days[0]?.[0] ?? null, to: days.at(-1)?.[0] ?? null, weeks };

const portfolio = {
  builtAt: new Date().toISOString(),
  syncedAt: snapshot.syncedAt,
  enrichedWith: Object.values(enrichment.repos)[0]?.model ?? null,
  user: snapshot.user,
  profile,
  roles,
  stats: {
    projects: projects.length,
    commitsTotal: projects.reduce((s, p) => s + p.commits.total, 0),
    commitsLastYear: projects.reduce((s, p) => s + p.commits.lastYear, 0),
    contributions: snapshot.contributions.total,
    activeLast30: projects.filter((p) => now - new Date(p.pushedAt) < 30 * 864e5).length,
    languages: languages.length,
  },
  activity,
  skills,
  languages,
  projects,
};

await writeFile(new URL('data/portfolio.json', root), JSON.stringify(portfolio, null, 2) + '\n');
console.log(`Built portfolio.json — ${projects.length} projects, ${skills.length} skills, ${languages.length} languages.`);

// Baselines only change when copy does; `report` says which write-ups are worth redoing.
await writeFile(new URL('data/copy-baseline.json', root), JSON.stringify(baselines, null, 1) + '\n');
const lines = report.map((r) => `${r.repo} (${r.kind}): ${r.status}, ${Math.round(r.support * 100)}% of its wording still in the README; removed ${r.dropped.join(', ')}`);
if (lines.length) console.log(`Copy out of date:\n  ${lines.join('\n  ')}`);
if (process.env.GITHUB_STEP_SUMMARY && lines.length) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Copy that no longer matches its README\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
