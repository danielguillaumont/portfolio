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
const cache = await read('data/enrichment.json', { repos: {}, lenses: null });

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
  required: ['title', 'tagline', 'summary', 'problem', 'approach', 'outcome', 'highlights', 'domains', 'skills', 'kind', 'status'],
  properties: {
    title: { type: 'string', description: 'Display name, properly cased (e.g. "Bomb Squad", "WhyFi").' },
    tagline: { type: 'string', description: 'One punchy line, max ~90 characters, concrete, no buzzwords.' },
    summary: { type: 'string', description: '2–3 plain-English sentences a recruiter understands.' },
    problem: { type: 'string', description: 'Case study: the problem this solves, 1–2 sentences.' },
    approach: { type: 'string', description: 'Case study: how it works / key engineering decisions, 2–3 sentences.' },
    outcome: { type: 'string', description: 'Case study: the result or proof (benchmarks, coverage, standards met). Only facts present in the README.' },
    highlights: { type: 'array', items: { type: 'string' }, description: '3–5 concrete, verifiable facts from the README (numbers, techniques, standards).' },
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

const LENS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: DOMAIN_IDS,
  properties: Object.fromEntries(
    DOMAIN_IDS.map((id) => [
      id,
      {
        type: 'object',
        additionalProperties: false,
        required: ['headline', 'pitch'],
        properties: {
          headline: { type: 'string', description: 'Max 8 words, first person implied, e.g. "Detection engineering that produces evidence."' },
          pitch: { type: 'string', description: '2 sentences for a hiring manager in this field, citing specific projects by name.' },
        },
      },
    ]),
  ),
};

const SYSTEM = `You write portfolio copy for a software engineer's personal site from their GitHub repositories.
Rules: be specific and factual — only claim what the README supports; prefer numbers, standards and named techniques over adjectives; no hype words ("cutting-edge", "revolutionary", "leverage", "seamless"); write for a hiring manager skimming in 10 seconds.
The owner works across seven disciplines and wants credit for breadth, so weight every discipline the work genuinely exercises — a security tool built as a FastAPI + Docker service also scores on software and cloud; a pipeline over CVE feeds scores high on data. Never invent work that is not there.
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
    cache.repos[repo.name] = { key, model: MODEL, generatedAt: new Date().toISOString(), ...data };
    changed++;
    console.log(`  ✦ enriched ${repo.name}`);
  } catch (err) {
    console.warn(`  ! ${repo.name}: ${err.message} — keeping previous copy`);
  }
}

// Lens pitches: one per discipline, regenerated whenever any project copy changed.
const lensKey = createHash('sha256')
  .update(JSON.stringify(Object.entries(cache.repos).map(([n, r]) => [n, r.key])))
  .digest('hex')
  .slice(0, 16);
if (FORCE || changed || cache.lenses?.key !== lensKey) {
  const brief = Object.entries(cache.repos)
    .filter(([n]) => !hidden.has(n))
    .map(([n, r]) => `${r.title} (${n}): ${r.tagline} Domains: ${DOMAIN_IDS.filter((d) => r.domains[d] >= 0.5).join(', ')}.`)
    .join('\n');
  try {
    const lenses = await ask(LENS_SCHEMA, `Write a headline and a 2-sentence pitch for each discipline, aimed at a hiring manager in that field, using these projects as evidence:\n${brief}`);
    cache.lenses = { key: lensKey, model: MODEL, generatedAt: new Date().toISOString(), ...lenses };
    console.log('  ✦ lens pitches updated');
  } catch (err) {
    console.warn(`  ! lens pitches: ${err.message}`);
  }
}

await writeFile(new URL('data/enrichment.json', root), JSON.stringify(cache, null, 2) + '\n');
console.log(`Enrichment done — ${changed} repo(s) updated with ${MODEL}.`);
