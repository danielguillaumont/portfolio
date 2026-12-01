#!/usr/bin/env node
// Step 2 of the pipeline: Claude reads each repo's README and writes portfolio copy
// (tagline, case study, domain weights, skills). Results are cached in data/enrichment.json
// keyed by a hash of the README + description + topics, so only new or changed repos cost tokens.
// Without ANTHROPIC_API_KEY (or an `ant auth login` profile) this step is skipped and the
// site falls back to curated overrides + keyword heuristics.
import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { DOMAINS, DOMAIN_IDS } from '../src/lib/domains.js';

const root = new URL('../', import.meta.url);
const read = async (p, fallback) => {
  try {
    return JSON.parse(await readFile(new URL(p, root), 'utf8'));
  } catch {
    return fallback;
  }
};

const MODEL = process.env.ENRICH_MODEL || 'claude-opus-5-5';
const FORCE = process.argv.includes('--force');
const snapshot = await read('data/github.json');
const overrides = await read('content/overrides.json', { hidden: [] });
const cache = await read('data/enrichment.json', { repos: {} });
delete cache.lenses; // role-page copy now lives in content/profile.json

if (!snapshot) throw new Error('Run sync-github first (data/github.json missing).');

let client;
try {
  client = new Anthropic();
  // Constructing never fails on missing creds; probe cheaply so CI without a key just skips.
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN && !process.env.ANTHROPIC_PROFILE) {
    await client.models.retrieve(MODEL);
  }
} catch {
  console.log('No Anthropic credentials — skipping AI enrichment (heuristics + overrides will be used).');
  process.exit(0);
}

const DOMAIN_GUIDE = DOMAINS.map((d) => `- ${d.id}: ${d.label} — ${d.blurb}`).join('\n');

const PROJECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'tagline', 'summary', 'problem', 'approach', 'outcome', 'highlights', 'results', 'domains', 'skills', 'kind', 'status'],
  properties: {
    title: { type: 'string', description: 'Display name, properly cased (e.g. "Bomb Squad", "WhyFi").' },
    tagline: { type: 'string', description: 'One punchy line, max ~90 characters, concrete, no buzzwords.' },
    summary: { type: 'string', description: '2–3 plain-English sentences a recruiter understands.' },
    problem: { type: 'string', description: 'Case study: the problem this solves, 1–2 sentences.' },
    approach: { type: 'string', description: 'Case study: how it works / key engineering decisions, 2–3 sentences.' },
    outcome: { type: 'string', description: 'Case study: the result or proof (benchmarks, coverage, standards met). Only facts present in the README.' },
    highlights: { type: 'array', items: { type: 'string' }, description: '3–5 concrete, verifiable facts from the README (numbers, techniques, standards).' },
    results: {
      type: 'array',
      description:
        'Up to 3 measured results the README states verbatim (benchmark scores, detection rates, test counts, latency), most impressive first. The first is shown huge on the site, so prefer one with a comparison against an existing tool or baseline. Empty array if the README has no measured numbers. Never estimate or round differently from the README.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['value', 'label', 'source', 'baseline_value', 'baseline_label', 'better', 'ours_number', 'baseline_number'],
        properties: {
          value: { type: 'string', description: 'Short display string, ≤ 8 characters if possible, e.g. "85/85", "0.9%", "#4", "+1.27 ms".' },
          label: { type: 'string', description: '≤ 7 words, lowercase start: what the number measures.' },
          source: { type: 'string', description: '≤ 12 words: the benchmark, dataset or test run the number comes from.' },
          baseline_value: { type: 'string', description: 'The compared tool/baseline result as stated in the README, or "" if none.' },
          baseline_label: { type: 'string', description: 'Name and version of the compared tool/baseline, or "".' },
          better: { type: 'string', enum: ['higher', 'lower', 'none'], description: '"none" unless both numbers are on the same numeric scale.' },
          ours_number: { type: 'number', description: 'Numeric form of value for a comparison bar, or 0 if better is "none".' },
          baseline_number: { type: 'number', description: 'Numeric form of baseline_value, or 0 if better is "none".' },
        },
      },
    },
    domains: {
      type: 'object',
      additionalProperties: false,
      required: DOMAIN_IDS,
      properties: Object.fromEntries(DOMAIN_IDS.map((id) => [id, { type: 'number', description: `0–1 weight for ${id}` }])),
    },
    skills: {
      type: 'array',
      description: '6–12 concrete technologies or practices evidenced in the repo, each tagged with the single best-fitting domain.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'domain'],
        properties: { name: { type: 'string' }, domain: { type: 'string', enum: DOMAIN_IDS } },
      },
    },
    kind: { type: 'string', enum: ['tool', 'platform', 'app', 'lab', 'pipeline', 'coursework'] },
    status: { type: 'string', enum: ['active', 'stable', 'prototype', 'coursework'] },
  },
};

const SYSTEM = `You write portfolio copy for a software engineer's personal site from their GitHub repositories.
Rules: be specific and factual — only claim what the README supports; prefer numbers, standards and named techniques over adjectives; no hype words ("cutting-edge", "revolutionary", "leverage", "seamless"); write for a hiring manager skimming in 10 seconds.
The site ranks projects for several role pages (security, software, networking & systems, cloud, AI, data), so weight every discipline the work genuinely exercises — a security tool built as a FastAPI + Docker service also scores on software and cloud; a pipeline over CVE feeds scores high on data. Never invent work that is not there.
Disciplines:
${DOMAIN_GUIDE}`;

async function ask(schema, content, maxTokens = 4000) {
  // Server-side fallbacks keep the pipeline running if a classifier declines
  // (security-tool READMEs can trip the cyber category).
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    system: SYSTEM,
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') throw new Error('refused');
  if (res.stop_reason === 'max_tokens') throw new Error('truncated');
  const text = res.content.find((b) => b.type === 'text')?.text;
  if (!text) throw new Error('no text block');
  return JSON.parse(text);
}

const hidden = new Set(overrides.hidden ?? []);
let changed = 0;
for (const repo of snapshot.repos) {
  if (hidden.has(repo.name)) continue;
  const key = createHash('sha256').update([repo.readmeHash, repo.description, repo.topics.join(',')].join('|')).digest('hex').slice(0, 16);
  if (!FORCE && cache.repos[repo.name]?.key === key) continue;
  const readme = repo.readme.length > 60000 ? repo.readme.slice(0, 60000) + '\n\n[README truncated for length]' : repo.readme;
  const prompt = `Repository: ${repo.name}
Description: ${repo.description || '(none)'}
Topics: ${repo.topics.join(', ') || '(none)'}
Languages: ${repo.languages.map((l) => `${l.name} ${(l.share * 100).toFixed(0)}%`).join(', ')}
Commits: ${repo.commits.total} total; created ${repo.createdAt.slice(0, 10)}, last push ${repo.pushedAt.slice(0, 10)}
Live site: ${repo.homepage || '(none)'}

README:
<readme>
${readme || '(empty README — infer conservatively from metadata, keep copy short, status "prototype" or "coursework")'}
</readme>`;
  try {
    const data = await ask(PROJECT_SCHEMA, prompt);
    data.results = (data.results ?? []).map((r) => ({
      value: r.value,
      label: r.label,
      source: r.source,
      baseline: r.baseline_value ? { value: r.baseline_value, label: r.baseline_label } : null,
      bar: r.better !== 'none' && r.baseline_value ? { ours: r.ours_number, base: r.baseline_number, better: r.better } : null,
    }));
    cache.repos[repo.name] = { key, model: MODEL, generatedAt: new Date().toISOString(), ...data };
    changed++;
    console.log(`  ✦ enriched ${repo.name}`);
  } catch (err) {
    console.warn(`  ! ${repo.name}: ${err.message} — keeping previous copy`);
  }
}

await writeFile(new URL('data/enrichment.json', root), JSON.stringify(cache, null, 2) + '\n');
console.log(`Enrichment done — ${changed} repo(s) updated with ${MODEL}.`);
