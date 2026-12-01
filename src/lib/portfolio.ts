import data from '../../data/portfolio.json';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DOMAINS, DOMAIN_IDS, DOMAIN_BY_ID } from './domains.js';

export type DomainId = (typeof DOMAIN_IDS)[number];
export type Lens = DomainId | 'all';
export type Project = (typeof data.projects)[number];

export const portfolio = data;
export const projects = data.projects as Project[];
export const profile = data.profile;
export { DOMAINS, DOMAIN_IDS, DOMAIN_BY_ID };

export const LENSES: Lens[] = ['all', ...(DOMAIN_IDS as DomainId[])];

/** Résumé PDFs that actually exist in /public — buttons only render for these. Per-lens files fall back to default. */
const resumeFiles = Object.fromEntries(
  Object.entries((profile.resumes ?? {}) as Record<string, string>).filter(([, p]) => existsSync(join(process.cwd(), 'public', p))),
);
export const resumeFor = (lens: Lens = 'all'): string | null => resumeFiles[lens] ?? resumeFiles.default ?? null;

/** How strongly a project represents a lens, blending discipline weight with activity and curation. */
export function relevance(p: Project, lens: Lens): number {
  const activity = Math.log2(2 + p.commits.total) / 10;
  const curated = p.featured ? 0.35 : 0;
  if (lens === 'all') return curated * 2 + activity;
  return (p.domains as Record<string, number>)[lens] * 1.6 + activity * 0.6 + curated * 0.5;
}

export const SELECTED_COUNT = 7;

/** Ordered slugs for the "Selected work" bento, per lens. */
export const selection: Record<Lens, string[]> = Object.fromEntries(
  LENSES.map((lens) => {
    const ranked =
      lens === 'all'
        ? [...projects].filter((p) => p.featured).sort((a, b) => (a.featuredRank ?? 99) - (b.featuredRank ?? 99))
        : [...projects].sort((a, b) => relevance(b, lens) - relevance(a, lens));
    return [lens, ranked.slice(0, SELECTED_COUNT).map((p) => p.slug)];
  }),
) as Record<Lens, string[]>;

/** Ordered slugs for the full index, per lens (recency for "all"). */
export const indexOrder: Record<Lens, string[]> = Object.fromEntries(
  LENSES.map((lens) => [
    lens,
    lens === 'all' ? projects.map((p) => p.slug) : [...projects].sort((a, b) => relevance(b, lens) - relevance(a, lens)).map((p) => p.slug),
  ]),
) as Record<Lens, string[]>;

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
export const fmt = (n: number) => n.toLocaleString('en-US');

export function topDomains(p: Project, min = 0.35): DomainId[] {
  return (DOMAIN_IDS as DomainId[])
    .filter((d) => (p.domains as Record<string, number>)[d] >= min)
    .sort((a, b) => (p.domains as Record<string, number>)[b] - (p.domains as Record<string, number>)[a]);
}

export function lensTitle(lens: Lens) {
  return lens === 'all' ? 'Full spectrum' : DOMAIN_BY_ID[lens].label;
}

/** Is this image a real screenshot (raster/gif) rather than a logo? */
export const isScreenshot = (src?: string | null) => !!src && /\.(png|jpe?g|gif|webp)(\?|$)/i.test(src) && !/logo|lockup|brand|icon/i.test(src);
