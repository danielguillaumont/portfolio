#!/usr/bin/env node
// Step 1 of the pipeline: snapshot every public, non-fork repo + activity from GitHub.
// Writes data/github.json. Needs a token: GITHUB_TOKEN / GH_TOKEN, or a logged-in `gh` CLI locally.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const profile = JSON.parse(await readFile(new URL('content/profile.json', root), 'utf8'));
const login = process.env.GITHUB_USER || profile.github;

function token() {
  const t = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (t) return t;
  try {
    return execSync('gh auth token', { encoding: 'utf8' }).trim();
  } catch {
    throw new Error('No GitHub token. Set GITHUB_TOKEN or run `gh auth login`.');
  }
}
const headers = { Authorization: `Bearer ${token()}`, 'User-Agent': 'portfolio-sync', 'X-GitHub-Api-Version': '2022-11-28' };

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GraphQL: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

async function rest(path, accept = 'application/vnd.github+json') {
  const res = await fetch(`https://api.github.com${path}`, { headers: { ...headers, Accept: accept } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`REST ${path}: ${res.status}`);
  return accept.includes('raw') ? res.text() : res.json();
}

const since = new Date(Date.now() - 365 * 864e5).toISOString();

const QUERY = /* GraphQL */ `
  query ($login: String!, $since: GitTimestamp!, $cursor: String) {
    user(login: $login) {
      name
      bio
      location
      company
      avatarUrl
      followers { totalCount }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
      repositories(first: 50, after: $cursor, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) {
        pageInfo { hasNextPage endCursor }
        nodes {
          name
          description
          url
          homepageUrl
          stargazerCount
          forkCount
          isArchived
          createdAt
          pushedAt
          openGraphImageUrl
          usesCustomOpenGraphImage
          primaryLanguage { name color }
          languages(first: 12, orderBy: { field: SIZE, direction: DESC }) { totalSize edges { size node { name color } } }
          repositoryTopics(first: 30) { nodes { topic { name } } }
          latestRelease { tagName publishedAt url }
          defaultBranchRef {
            name
            target {
              ... on Commit {
                allTime: history(first: 1) { totalCount }
                recent: history(first: 100, since: $since) { totalCount nodes { committedDate messageHeadline url } }
              }
            }
          }
        }
      }
    }
  }
`;

let cursor = null;
let user;
const repos = [];
do {
  const data = await gql(QUERY, { login, since, cursor });
  user ??= data.user;
  repos.push(...data.user.repositories.nodes);
  const page = data.user.repositories.pageInfo;
  cursor = page.hasNextPage ? page.endCursor : null;
} while (cursor);

const out = [];
for (const r of repos) {
  const readme = (await rest(`/repos/${login}/${r.name}/readme`, 'application/vnd.github.raw')) ?? '';
  const commit = r.defaultBranchRef?.target;
  const total = r.languages.totalSize || 1;
  out.push({
    name: r.name,
    description: r.description ?? '',
    url: r.url,
    homepage: r.homepageUrl || null,
    stars: r.stargazerCount,
    forks: r.forkCount,
    archived: r.isArchived,
    createdAt: r.createdAt,
    pushedAt: r.pushedAt,
    socialImage: r.usesCustomOpenGraphImage ? r.openGraphImageUrl : null,
    branch: r.defaultBranchRef?.name ?? 'main',
    topics: r.repositoryTopics.nodes.map((n) => n.topic.name),
    languages: r.languages.edges.map((e) => ({ name: e.node.name, color: e.node.color, share: +(e.size / total).toFixed(4) })),
    release: r.latestRelease,
    commits: {
      total: commit?.allTime.totalCount ?? 0,
      lastYear: commit?.recent.totalCount ?? 0,
      recent: (commit?.recent.nodes ?? []).map((c) => ({ date: c.committedDate, message: c.messageHeadline, url: c.url })),
    },
    readme,
    readmeHash: createHash('sha256').update(readme).digest('hex').slice(0, 16),
  });
  process.stdout.write(`  ✓ ${r.name}\n`);
}

const calendar = user.contributionsCollection.contributionCalendar;
const snapshot = {
  syncedAt: new Date().toISOString(),
  login,
  user: {
    name: user.name,
    bio: user.bio,
    location: user.location,
    company: user.company,
    avatarUrl: user.avatarUrl,
    followers: user.followers.totalCount,
  },
  contributions: {
    total: calendar.totalContributions,
    days: calendar.weeks.flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount])),
  },
  repos: out,
};

await mkdir(new URL('data/', root), { recursive: true });
await writeFile(new URL('data/github.json', root), JSON.stringify(snapshot, null, 2) + '\n');
console.log(`Synced ${out.length} repos for ${login} (${calendar.totalContributions} contributions this year).`);
