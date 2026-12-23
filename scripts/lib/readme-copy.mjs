// Case-study text straight from a README, for projects with no current written copy.
// Finds the sections that answer problem and approach by their headings and takes their opening prose.
// Outcomes are never guessed: a result without its context is worse than none.
import { marked } from 'marked';

const SECTIONS = {
  problem: [/\bproblem\b/i, /^why\b(?!.*\b(portfolio|built|not)\b)/i, /why it matters/i, /in 30 seconds/i],
  approach: [/^what .*\bdoes\b/i, /what i built/i, /how it works/i, /how it.?s built/i, /under the hood/i, /^architecture/i],
};

export const plainText = (md) =>
  String(md)
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/(^|\W)[*_](\S(?:.*?\S)?)[*_](?=\W|$)/g, '$1$2')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** Whole sentences, up to about `max` characters. */
export function clip(text, max = 480) {
  if (text.length <= max) return text;
  let out = '';
  for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)) {
    if (out && out.length + s.length + 1 > max) break;
    out += (out ? ' ' : '') + s;
  }
  return out.length <= max * 1.4 ? out : out.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

/** @returns {{ summary?: string, problem?: string, approach?: string }} */
export function readmeCopy(md = '') {
  const sections = [{ title: '', prose: [] }]; // the first one holds the text above the first heading
  for (const t of marked.lexer(md)) {
    if (t.type === 'heading') sections.push({ title: plainText(t.text), prose: [] });
    else if (t.type === 'paragraph') {
      const text = plainText(t.text);
      // Skip image/badge/link rows, captions, commands and short lead-ins to a table or list.
      if (text.length < 100 || !/[.!?:]$/.test(text) || /^(run|see|download|install|clone|priority)\b/i.test(text)) continue;
      sections.at(-1).prose.push(text.replace(/:$/, '.'));
    }
  }
  const out = {};
  // The introduction: prose before the first section heading (a README's # title doesn't end it).
  const intro = sections.slice(0, 2).filter((s, i) => i === 0 || md.trimStart().startsWith('# ')).flatMap((s) => s.prose);
  if (intro.length) out.summary = clip(intro.slice(0, 2).join(' '));
  const used = new Set();
  for (const [field, patterns] of Object.entries(SECTIONS)) {
    for (const re of patterns) {
      const s = sections.find((x) => !used.has(x) && x.prose.length && re.test(x.title));
      if (!s) continue;
      used.add(s);
      out[field] = clip(s.prose.slice(0, 2).join(' '));
      break;
    }
  }
  return out;
}
