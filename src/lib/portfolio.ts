import data from '../../data/portfolio.json';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES, ROLE_IDS, ROLE_BY_ID } from './roles.js';

export type RoleId = (typeof ROLE_IDS)[number];
export type View = RoleId | 'all';
export type Project = (typeof data.projects)[number];
export type Result = Project['results'][number];

export const portfolio = data;
export const projects = data.projects as Project[];
export const profile = data.profile;
export { ROLES, ROLE_IDS, ROLE_BY_ID };

/** Résumé PDFs that actually exist in /public; buttons only render for these. Per-role files fall back to default. */
const resumeFiles = Object.fromEntries(
  Object.entries((profile.resumes ?? {}) as Record<string, string>).filter(([, p]) => existsSync(join(process.cwd(), 'public', p))),
);
export const resumeFor = (view: View = 'all'): string | null => resumeFiles[view] ?? resumeFiles.default ?? null;

const roleW = (p: Project, role: RoleId) => (p.roles as Record<string, number>)[role] ?? 0;

/** How strongly a project should rank on a page: role fit first, then curation, evidence and activity. */
export function relevance(p: Project, view: View): number {
  const activity = Math.log2(2 + p.commits.total) / 10;
  const curated = p.featured ? 0.4 - (p.featuredRank ?? 0) * 0.02 : 0;
  const evidence = p.results.length ? 0.15 : 0;
  if (view === 'all') return curated * 2 + evidence + activity * 0.5;
  return roleW(p, view) * 1.8 + curated * 0.6 + evidence + activity * 0.4;
}

const ranked = (view: View) => [...projects].sort((a, b) => relevance(b, view) - relevance(a, view));

/** Case-study rows shown under "Selected work". */
export const WORK_COUNT = 6;
export function selectionFor(view: View): Project[] {
  if (view === 'all') return projects.filter((p) => p.featured).sort((a, b) => (a.featuredRank ?? 99) - (b.featuredRank ?? 99)).slice(0, WORK_COUNT);
  return ranked(view)
    .filter((p) => roleW(p, view) >= 0.3)
    .slice(0, WORK_COUNT);
}

/** Full index order: recency on the home page, relevance on role pages. */
export const indexFor = (view: View): Project[] => (view === 'all' ? projects : ranked(view));

/** Projects that count toward a role (used for role cards and index filter chips). */
export const projectsForRole = (role: RoleId, min = 0.4) => ranked(role).filter((p) => roleW(p, role) >= min);

/** The three headline figures under the hero. */
export function heroFigures(view: View): { project: Project; result: Result }[] {
  const pool = view === 'all' ? selectionFor('all') : ranked(view).filter((p) => roleW(p, view) >= 0.3);
  return pool
    .filter((p) => p.results.length)
    .slice(0, 3)
    .map((p) => ({ project: p, result: p.results[0] }));
}

export const bySlug = Object.fromEntries(projects.map((p) => [p.slug, p])) as Record<string, Project>;

export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  if (s < 86400 * 365) return `${Math.round(s / (86400 * 30))}mo ago`;
  return `${(s / (86400 * 365)).toFixed(1)}y ago`;
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
export const fmtMonth = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'short' });

/** Up to n language names, most-used first. */
export const stack = (p: Project, n = 3) => p.languages.slice(0, n).map((l) => l.name);

export const KIND_LABEL: Record<string, string> = {
  tool: 'Tool',
  platform: 'Platform',
  pipeline: 'Data pipeline',
  app: 'App',
  lab: 'Lab',
  coursework: 'Coursework',
  library: 'Library',
};
export const STATUS_LABEL: Record<string, string> = { active: 'Active', stable: 'Stable', prototype: 'Prototype', archived: 'Archived', coursework: 'Coursework' };

/** Is this image a real screenshot (raster/gif) rather than a logo? */
export const isScreenshot = (src?: string | null) => !!src && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(src) && !/logo|lockup|brand|icon/i.test(src);

/** Skills for a view, grouped into recruiter-scannable buckets. */
const GROUPS: { id: string; label: string; domains: string[] }[] = [
  { id: 'security', label: 'Security', domains: ['security'] },
  { id: 'software', label: 'Software & web', domains: ['software'] },
  { id: 'cloud', label: 'Cloud & DevOps', domains: ['cloud'] },
  { id: 'infra', label: 'Networking & systems', domains: ['networking', 'systems'] },
  { id: 'ai', label: 'AI', domains: ['ai'] },
  { id: 'data', label: 'Data', domains: ['data'] },
];
export function skillGroups(view: View, perGroup = 12) {
  const order = view === 'all' ? GROUPS : [...GROUPS].sort((a, b) => rank(a) - rank(b));
  function rank(g: (typeof GROUPS)[number]) {
    const pref = ROLE_BY_ID[view as RoleId].skillDomains as string[];
    const i = pref.findIndex((d) => g.domains.includes(d));
    return i === -1 ? 99 : i;
  }
  const langs = { id: 'languages', label: 'Languages', items: portfolio.languages.filter((l) => l.projects > 0).slice(0, 12).map((l) => l.name) };
  const groups = order.map((g) => ({
    id: g.id,
    label: g.label,
    items: portfolio.skills
      .filter((s) => g.domains.includes(s.domain) && !portfolio.languages.some((l) => l.name.toLowerCase() === s.name.toLowerCase()))
      .slice(0, perGroup)
      .map((s) => s.name),
  }));
  return [langs, ...groups].filter((g) => g.items.length);
}
