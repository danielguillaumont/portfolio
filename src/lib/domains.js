// The seven disciplines, in spectral order (red → violet).
// Shared by the data pipeline (Node) and the site (Astro), so keep it plain JS.

/** @typedef {'security'|'systems'|'networking'|'software'|'cloud'|'ai'|'data'} DomainId */

export const DOMAINS = /** @type {const} */ ([
  {
    id: 'security',
    label: 'Security',
    role: 'Security Engineer',
    color: '#ff4d5e',
    blurb: 'Detection engineering, DFIR, AppSec, identity & GRC — tooling that turns signals into evidence.',
  },
  {
    id: 'systems',
    label: 'Systems',
    role: 'Systems Administrator',
    color: '#ff8a3d',
    blurb: 'Windows & Linux endpoints, PowerShell automation, hardening and health at fleet scale.',
  },
  {
    id: 'networking',
    label: 'Networking',
    role: 'Network Engineer',
    color: '#ffd23f',
    blurb: 'DNS, routing, VPN gateways and diagnostics that explain why the network is broken.',
  },
  {
    id: 'software',
    label: 'Software',
    role: 'Software Developer',
    color: '#3ee39b',
    blurb: 'Full-stack web, native mobile and desktop apps — Python, TypeScript, Go, C#, Swift, Kotlin, Rust.',
  },
  {
    id: 'cloud',
    label: 'Cloud & DevOps',
    role: 'Cloud / DevOps Engineer',
    color: '#2fd3ff',
    blurb: 'Azure & Entra ID, Kubernetes, Terraform, Docker and CI/CD pipelines that ship themselves.',
  },
  {
    id: 'ai',
    label: 'AI',
    role: 'AI Engineer',
    color: '#7280ff',
    blurb: 'LLM agents, MCP, prompt-injection defense and ML — building with AI and securing it.',
  },
  {
    id: 'data',
    label: 'Data',
    role: 'Data Engineer',
    color: '#c27bff',
    blurb: 'Daily pipelines, DuckDB & dbt models, verified datasets and the dashboards on top.',
  },
]);

export const DOMAIN_IDS = DOMAINS.map((d) => d.id);
export const DOMAIN_BY_ID = Object.fromEntries(DOMAINS.map((d) => [d.id, d]));

// Keyword → domain weight hints, used when no Claude enrichment or override exists.
// Matched against topics, languages and description (lower-cased, word-ish match).
const HINTS = {
  security: ['security', 'cybersecurity', 'siem', 'dfir', 'incident-response', 'threat', 'malware', 'mitre', 'attack', 'detection', 'red-team', 'blue-team', 'purple-team', 'pentest', 'appsec', 'devsecops', 'honeytoken', 'deception', 'phishing', 'vulnerability', 'cve', 'compliance', 'grc', 'audit', 'soc', 'yara', 'sigma', 'iam', 'tamper', 'intrusion', 'password', 'firewall', 'exploit', 'magecart', 'pci'],
  systems: ['powershell', 'windows', 'linux', 'endpoint', 'sysadmin', 'diagnostic', 'registry', 'active-directory', 'group-policy', 'hids', 'file-integrity', 'microsoft-365', 'intune', 'bash', 'shell', 'health'],
  networking: ['network', 'networking', 'dns', 'traceroute', 'wireguard', 'vpn', 'tcp', 'ip', 'routing', 'wifi', 'packet', 'firewall', 'proxy', 'gateway', 'latency'],
  software: ['typescript', 'javascript', 'react', 'nextjs', 'fastapi', 'asp.net', 'c#', 'java', 'kotlin', 'swift', 'swiftui', 'android', 'ios', 'tauri', 'rust', 'go', 'golang', 'api', 'mvc', 'web', 'app', 'full-stack', 'cli', 'playwright'],
  cloud: ['azure', 'aws', 'gcp', 'cloud', 'kubernetes', 'k8s', 'terraform', 'docker', 'github-actions', 'ci', 'cd', 'devops', 'entra-id', 'serverless', 'vercel', 'render', 'helm'],
  ai: ['ai', 'llm', 'mcp', 'machine-learning', 'ml', 'agent', 'agents', 'ai-agents', 'prompt-injection', 'ai-security', 'llm-security', 'ai-red-teaming', 'mitre-atlas', 'openai', 'claude', 'nlp'],
  data: ['data', 'data-engineering', 'dbt', 'duckdb', 'sql', 'etl', 'pipeline', 'analytics', 'dashboard', 'epss', 'dataset', 'kql', 'pandas', 'notebook', 'osv', 'sbom', 'threat-intelligence', 'telemetry'],
};

/**
 * Cheap heuristic domain weights (0..1) from repo metadata.
 * @param {{topics?: string[], languages?: {name:string}[], description?: string}} repo
 */
export function heuristicDomains(repo) {
  const bag = [
    ...(repo.topics ?? []),
    ...(repo.languages ?? []).map((l) => l.name.toLowerCase()),
    ...String(repo.description ?? '').toLowerCase().split(/[^a-z0-9#.+-]+/),
  ].map((s) => s.toLowerCase());
  const raw = {};
  for (const id of DOMAIN_IDS) {
    raw[id] = HINTS[id].reduce((n, kw) => n + bag.filter((w) => w === kw || w.includes(kw + '-') || w.endsWith('-' + kw)).length, 0);
  }
  // Every repo is software to some degree — it is code.
  raw.software = Math.max(raw.software, 1);
  const max = Math.max(...Object.values(raw));
  return Object.fromEntries(DOMAIN_IDS.map((id) => [id, round(raw[id] / max)]));
}

// Canonical names so "Sigma rules", "Sigma / KQL" and "Sigma" count as one skill.
const ALIASES = [
  [/^model context protocol|^mcp\b/i, 'MCP'],
  [/entra id/i, 'Entra ID'],
  [/^(microsoft )?sentinel/i, 'Microsoft Sentinel'],
  [/^postgres(ql)?\b/i, 'PostgreSQL'],
  [/^swift\s*\d/i, 'Swift'],
  [/^python\b/i, 'Python'],
  [/^sigma\b/i, 'Sigma'],
  [/^terraform\b/i, 'Terraform'],
  [/^kubernetes\b/i, 'Kubernetes'],
  [/^github actions/i, 'GitHub Actions'],
  [/^docker\b/i, 'Docker'],
  [/^playwright\b/i, 'Playwright'],
  [/^tailwind/i, 'Tailwind CSS'],
  [/^sarif\b/i, 'SARIF'],
  [/^ed25519|^ed25519 signing/i, 'Ed25519 signing'],
  [/^jwt\b/i, 'JWT'],
  [/^powershell\b/i, 'PowerShell'],
  [/^next\.?js/i, 'Next.js'],
  [/^tauri/i, 'Tauri'],
  [/^vapor/i, 'Vapor'],
  [/^go(lang)?$/i, 'Go'],
];

/** Normalise one raw skill string into one or more canonical skill names. */
export function canonicalSkills(raw) {
  const clean = String(raw).replace(/\s*\([^)]*\)/g, '').trim();
  const parts = clean.split(/\s+\/\s+/);
  const pieces = parts.length > 1 && parts.every((p) => p.split(/\s+/).length <= 2) ? parts : [clean];
  return pieces.map((p) => {
    for (const [re, name] of ALIASES) if (re.test(p)) return name;
    return p;
  });
}

const SKILL_HINTS = {
  security: /attack|att&ck|mitre|sigma|yara|sarif|siem|security|pci|nist|iso|soc ?2|cis\b|owasp|argon|hmac|ed25519|sigstore|cosign|in-toto|rbac|jwt|oauth|cedar|kev|epss|cve|nvd|osv|threat|honey|phish|scuba|maester|defender|bitlocker|firewall|csp|content security|hash|signing|integrity|forensic|ocsf|splunk|elastic|cef|sbom|cyclonedx|spdx|codeql|bandit|pip-audit|sandbox|malware|reachability|supply.chain|static analysis|evidence/i,
  systems: /powershell|pester|windows|cim|wmi|systemd|inotify|dpkg|rpm|linux|bash|endpoint|intune|active directory|group policy|graph/i,
  networking: /dns|icmp|network|calico|wireguard|tcp|traceroute|gateway|proxy|json-rpc|mapkit|core location|http/i,
  cloud: /azure|aws|s3|dynamo|boto|bicep|logic apps|terraform|kubernetes|docker|github actions|vercel|render|neon|entra|kind\b|helm|prometheus|opentelemetry|ci\b/i,
  ai: /mcp|llm|claude|prompt|atlas|ai\b|machine learning|agent|model/i,
  data: /duckdb|dbt|sql|sqlite|sqlalchemy|alembic|fluent|room|entity framework|forecast|bootstrap stat|statistic|experiment|benchmark|pipeline|dataset|kql|nosql|pandas|analytics/i,
};

/** Best-fit discipline for a skill name, with a fallback (usually the project's dominant domain). */
export function classifySkill(name, fallback = 'software') {
  for (const id of ['ai', 'data', 'cloud', 'security', 'networking', 'systems']) if (SKILL_HINTS[id].test(name)) return id;
  return /python|typescript|javascript|react|go\b|rust|swift|kotlin|c#|asp\.net|java|vite|fastapi|next|tauri|vapor|razor|compose|testing|pytest|uv\b|ruff|pyright|cli|mvc|tree-sitter|ast\b|html|css|json|rest|api|material|mvvm|xcode|ios|android/i.test(name)
    ? 'software'
    : fallback;
}

export const round =(n, p = 2) => Math.round(n * 10 ** p) / 10 ** p;

/** Dominant domain id for a weights object. */
export function dominant(weights) {
  return DOMAIN_IDS.reduce((best, id) => ((weights[id] ?? 0) > (weights[best] ?? 0) ? id : best), DOMAIN_IDS[0]);
}
