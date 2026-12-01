#!/usr/bin/env node
// Step 3 of the pipeline: merge GitHub snapshot + Claude enrichment + hand overrides
// into data/portfolio.json, the single file the site renders from.
// Priority per field: overrides > enrichment > heuristics.
import { readFile, writeFile } from 'node:fs/promises';
import { marked } from 'marked';
import { DOMAIN_IDS, heuristicDomains, dominant, round, canonicalSkills, classifySkill } from '../src/lib/domains.js';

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
const enrichment = await read('data/enrichment.json', { repos: {}, lenses: null });
const overrides = await read('content/overrides.json', {});
const profile = await read('content/profile.json');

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
    if (/shields\.io|badge|badgen|codecov|actions\/workflows|img\.shields|\/icons?\//i.test(src)) continue;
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

const projects = [];
for (const repo of snapshot.repos) {
  if (hidden.has(repo.name)) continue;
  const ai = enrichment.repos[repo.name] ?? {};
  const ov = overrides.projects?.[repo.name] ?? {};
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
  const readmeHtml = renderReadme(repo.readme, repo);
  projects.push({
    slug: repo.name.toLowerCase(),
    name: repo.name,
    title: ov.title ?? ai.title ?? prettify(repo.name),
    tagline: ov.tagline ?? ai.tagline ?? repo.description ?? '',
    summary: ov.summary ?? ai.summary ?? repo.description ?? '',
    problem: ov.problem ?? ai.problem ?? '',
    approach: ov.approach ?? ai.approach ?? '',
    outcome: ov.outcome ?? ai.outcome ?? '',
    highlights: ov.highlights ?? ai.highlights ?? [],
    kind: ov.kind ?? ai.kind ?? 'tool',
    status: ov.status ?? ai.status ?? (repo.commits.lastYear > 20 ? 'active' : 'stable'),
    domains,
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
// Each discipline's share of the work: domain weight × activity (log-scaled commits),
// so one huge repo can't drown out the rest.
const activity = (p) => 1 + Math.log2(1 + p.commits.total);
const domainScore = Object.fromEntries(DOMAIN_IDS.map((id) => [id, projects.reduce((s, p) => s + p.domains[id] * activity(p), 0)]));
const scoreSum = Object.values(domainScore).reduce((a, b) => a + b, 0) || 1;
const domainStats = Object.fromEntries(
  DOMAIN_IDS.map((id) => {
    const ps = projects.filter((p) => p.domains[id] >= 0.4).sort((a, b) => b.domains[id] * activity(b) - a.domains[id] * activity(a));
    return [id, { share: round(domainScore[id] / scoreSum, 3), projects: ps.length, top: ps.slice(0, 3).map((p) => p.slug) }];
  }),
);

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

const feed = projects
  .flatMap((p) => p.recentCommits.map((c) => ({ ...c, repo: p.slug, title: p.title, domain: p.dominant })))
  .sort((a, b) => new Date(b.date) - new Date(a.date))
  .slice(0, 14);

const lenses = Object.fromEntries(
  DOMAIN_IDS.map((id) => [
    id,
    {
      headline: profile.lenses?.[id]?.headline ?? enrichment.lenses?.[id]?.headline ?? '',
      pitch: profile.lenses?.[id]?.pitch ?? enrichment.lenses?.[id]?.pitch ?? '',
    },
  ]),
);

const portfolio = {
  builtAt: new Date().toISOString(),
  syncedAt: snapshot.syncedAt,
  enrichedWith: enrichment.lenses?.model ?? Object.values(enrichment.repos)[0]?.model ?? null,
  user: snapshot.user,
  profile,
  lenses,
  stats: {
    projects: projects.length,
    commitsTotal: projects.reduce((s, p) => s + p.commits.total, 0),
    commitsLastYear: projects.reduce((s, p) => s + p.commits.lastYear, 0),
    contributions: snapshot.contributions.total,
    activeLast30: projects.filter((p) => now - new Date(p.pushedAt) < 30 * 864e5).length,
    languages: languages.length,
  },
  domainStats,
  skills,
  languages,
  contributions: snapshot.contributions.days,
  feed,
  projects,
};

await writeFile(new URL('data/portfolio.json', root), JSON.stringify(portfolio, null, 2) + '\n');
console.log(`Built portfolio.json — ${projects.length} projects, ${skills.length} skills, ${languages.length} languages.`);
