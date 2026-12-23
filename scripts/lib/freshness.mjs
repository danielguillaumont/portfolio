// Keeps written copy honest as projects change. When copy is written (or edited), we record which of
// its words and numbers the repo's README backed at that moment. On every later build we look for them again:
//   - a number that left the README takes its sentence, highlight or result figure with it;
//   - when most of the vocabulary is gone the project was rewritten, so all of the old copy is dropped
//     and the site falls back to text taken from the current README.
// No AI and no manual step. If the README comes back, so does the copy.
import { createHash } from 'node:crypto';

/** Below this share of still-backed words, the copy describes a different product. */
export const REWRITTEN_BELOW = 0.55;
/** Stricter bar when the GitHub description hasn't changed: a README that was only shortened is not a new product. */
export const REWRITTEN_BELOW_SAME_DESCRIPTION = 0.3;
/** A single paragraph is dropped below this, even when the project as a whole still matches. */
export const PARAGRAPH_BELOW = 0.45;
const MIN_TERMS = 8; // too few words to judge by vocabulary

const STOP = new Set(
  'about after against also another around because been before being between both cannot could does done each either every first from have into itself just last like made make many more most much must only other over same should since some such than that their them then there these they this those through under until upon used uses using very what when where which while whose will with within without would your'.split(' '),
);
const plain = (s) => String(s ?? '').replace(/https?:\/\/\S+/g, ' ');
const wordsOf = (s) => new Set((plain(s).toLowerCase().match(/[a-z][a-z0-9+#]{3,}/g) ?? []).filter((w) => !STOP.has(w)));
/** Numbers of two or more digits, or with a decimal: single digits are too common to prove anything. */
const numbersOf = (s) => new Set((plain(s).match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, '')).filter((n) => n.length > 1));

const source = (repo) => `${repo.readme ?? ''}\n${repo.description ?? ''}\n${(repo.topics ?? []).join(' ')}`;
const resultText = (r) => [r.value, r.label, r.baseline?.value, r.baseline?.label, r.source].filter(Boolean).join(' ');
const PARAGRAPHS = ['summary', 'problem', 'approach', 'outcome'];
const allText = (copy) => [...PARAGRAPHS.map((f) => copy[f]), ...(copy.highlights ?? []), ...(copy.results ?? []).map(resultText)].filter(Boolean).join('\n');

/** Changes whenever the written copy does, which is what triggers a new baseline. */
export const copyHash = (copy) => createHash('sha256').update(JSON.stringify([copy.tagline, allText(copy)])).digest('hex').slice(0, 16);

/** What the README backs right now, for copy written right now. */
export function takeBaseline(copy, repo) {
  const src = source(repo);
  const w = wordsOf(src), n = numbersOf(src);
  const text = allText(copy);
  return {
    copy: copyHash(copy),
    readme: repo.readmeHash ?? null,
    description: repo.description ?? '',
    words: [...wordsOf(text)].filter((x) => w.has(x)).sort(),
    numbers: [...numbersOf(text)].filter((x) => n.has(x)).sort(),
  };
}

/** How telling a word is: rare across all of the READMEs counts for more, so shared jargon can't hide a rewrite. */
export function wordWeights(repos) {
  const df = new Map();
  for (const r of repos) for (const w of wordsOf(source(r))) df.set(w, (df.get(w) ?? 0) + 1);
  return (w) => Math.log((repos.length + 1) / (df.get(w) ?? 1)) ** 2;
}

const share = (words, now, weight) => {
  let kept = 0, total = 0;
  for (const w of words) {
    total += weight(w);
    if (now.has(w)) kept += weight(w);
  }
  return total ? kept / total : 1;
};

const sentences = (s) => s.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);

/**
 * Copy with everything the current README no longer backs taken out.
 * @returns {{ copy: object, status: 'current'|'trimmed'|'rewritten', support: number, dropped: string[] }}
 */
export function freshCopy(copy, baseline, repo, weight = () => 1) {
  const src = source(repo);
  const nowWords = wordsOf(src), nowNumbers = numbersOf(src);
  const support = share(baseline.words, nowWords, weight);
  const sameDescription = (repo.description ?? '') === baseline.description;
  const bar = sameDescription ? REWRITTEN_BELOW_SAME_DESCRIPTION : REWRITTEN_BELOW;
  if (baseline.words.length >= MIN_TERMS && support < bar) {
    // A name can outlive a rewrite, but only if the README still uses it.
    const keep = copy.title && src.toLowerCase().includes(copy.title.toLowerCase()) ? { title: copy.title } : {};
    return { copy: keep, status: 'rewritten', support, dropped: ['all copy'] };
  }

  const backed = new Set(baseline.words);
  const gone = new Set(baseline.numbers.filter((x) => !nowNumbers.has(x)));
  const stale = (text) => [...numbersOf(text)].some((x) => gone.has(x));
  const drifted = (text) => {
    if (sameDescription) return false; // shortened, not changed: only its numbers need checking
    const terms = [...wordsOf(text)].filter((x) => backed.has(x));
    return terms.length >= MIN_TERMS && share(terms, nowWords, weight) < PARAGRAPH_BELOW;
  };
  const out = { ...copy };
  const dropped = [];
  for (const f of PARAGRAPHS) {
    if (!copy[f]) continue;
    const kept = drifted(copy[f]) ? '' : sentences(copy[f]).filter((s) => !stale(s)).join(' ');
    if (kept === copy[f]) continue;
    dropped.push(f);
    if (kept) out[f] = kept;
    else delete out[f];
  }
  for (const [f, text] of [['highlights', String], ['results', resultText]]) {
    if (!copy[f]) continue;
    out[f] = copy[f].filter((x) => !stale(text(x)) && !drifted(text(x)));
    if (out[f].length === copy[f].length) continue;
    dropped.push(`${copy[f].length - out[f].length} of ${copy[f].length} ${f}`);
    if (!out[f].length) delete out[f];
  }
  // The GitHub description is the owner's own one-liner: if it moved on, it beats an older tagline.
  if (copy.tagline && repo.description && repo.description !== baseline.description) {
    delete out.tagline;
    dropped.push('tagline');
  }
  return { copy: out, status: dropped.length ? 'trimmed' : 'current', support, dropped };
}
