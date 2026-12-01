// Role pages: one URL per kind of application (put /security on a security résumé, etc.).
// Structure lives here; the headline/pitch copy lives in content/profile.json → roles.<id>.
// Discipline weights (src/lib/domains.js) are used only to rank projects — never displayed.

/** @typedef {Record<string, number>} Domains */

export const ROLES = [
  {
    id: 'security',
    label: 'Security',
    title: 'Security engineering',
    seeking: ['SOC analyst', 'Detection engineering', 'Application security', 'Cloud security'],
    skillDomains: ['security', 'cloud', 'ai'],
    weight: (/** @type {Domains} */ d) => d.security,
  },
  {
    id: 'software',
    label: 'Software',
    title: 'Software engineering',
    seeking: ['Backend', 'Full-stack', 'Mobile', 'Developer tooling'],
    skillDomains: ['software', 'data', 'cloud'],
    weight: (d) => d.software,
  },
  {
    id: 'networking',
    label: 'Networking & systems',
    title: 'Networking & systems',
    seeking: ['Network engineering', 'Systems administration', 'IT infrastructure', 'Endpoint support'],
    skillDomains: ['networking', 'systems', 'cloud'],
    weight: (d) => Math.max(d.networking, d.systems),
  },
  {
    id: 'cloud',
    label: 'Cloud & DevOps',
    title: 'Cloud & DevOps',
    seeking: ['Cloud engineering', 'DevOps', 'Platform', 'Infrastructure as code'],
    skillDomains: ['cloud', 'systems', 'security'],
    weight: (d) => d.cloud,
  },
  {
    id: 'ai',
    label: 'AI',
    title: 'AI engineering',
    seeking: ['AI engineering', 'LLM agent tooling', 'AI security', 'Evaluation'],
    skillDomains: ['ai', 'security', 'software'],
    weight: (d) => d.ai,
  },
  {
    id: 'data',
    label: 'Data',
    title: 'Data engineering',
    seeking: ['Data engineering', 'Analytics engineering', 'Pipelines', 'Security data'],
    skillDomains: ['data', 'software', 'cloud'],
    weight: (d) => d.data,
  },
];

export const ROLE_IDS = ROLES.map((r) => r.id);
export const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r]));

/** 0–1: how strongly a project represents a role. */
export const roleWeight = (domains, roleId) => Math.max(0, Math.min(1, ROLE_BY_ID[roleId].weight(domains)));
