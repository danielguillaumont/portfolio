import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyHash, freshCopy, takeBaseline } from './freshness.mjs';
import { readmeCopy } from './readme-copy.mjs';

const copy = {
  title: 'Harbor',
  tagline: 'Hospital imaging in the cloud',
  approach: 'Harbor sends DICOM images and HL7 orders from hospital scanners across an encrypted bridge into the archive. Radiologists open 1,250 studies daily.',
  highlights: ['Restores 98.5% of studies', 'Checksummed backups of the archive'],
  results: [{ value: '1,250', label: 'studies daily' }, { value: '98.5%', label: 'restored' }],
};
const repo = {
  description: 'Hospital imaging in the cloud',
  readme: 'Harbor sends DICOM images and HL7 orders from hospital scanners across an encrypted bridge into the archive. Radiologists open 1,250 studies daily. Checksummed backups; restores 98.5% of studies.',
};
const base = takeBaseline(copy, repo);

test('unchanged README keeps everything', () => {
  const r = freshCopy(copy, base, repo);
  assert.equal(r.status, 'current');
  assert.deepEqual(r.copy, copy);
});
test('number formatting is not a change', () => {
  assert.equal(freshCopy(copy, base, { ...repo, readme: repo.readme.replace('1,250', '1250') }).status, 'current');
});
test('a changed number removes only what relied on it', () => {
  const r = freshCopy(copy, base, { ...repo, readme: repo.readme.replace('1,250', '4,000') });
  assert.equal(r.status, 'trimmed');
  assert.doesNotMatch(r.copy.approach, /1,250/);
  assert.match(r.copy.approach, /DICOM/);
  assert.deepEqual(r.copy.results.map((x) => x.value), ['98.5%']);
  assert.equal(r.copy.highlights.length, 2);
});
test('a rewritten project loses all old copy but keeps a name still in use', () => {
  const r = freshCopy(copy, base, { description: 'Terraform gate for AWS', readme: 'Harbor blocks risky Terraform plans and maps IAM attack paths.' });
  assert.equal(r.status, 'rewritten');
  assert.deepEqual(r.copy, { title: 'Harbor' });
});
test('a README that was only shortened keeps the prose', () => {
  const r = freshCopy(copy, base, { ...repo, readme: 'Harbor sends DICOM images and HL7 orders into the archive. 1,250 studies daily, 98.5% restored.' });
  assert.equal(r.status, 'current');
});
test('a renamed project loses the old name too', () => {
  assert.deepEqual(freshCopy(copy, base, { description: 'New', readme: 'Quayside blocks Terraform plans.' }).copy, {});
});
test('a new GitHub description replaces the old tagline', () => {
  assert.equal(freshCopy(copy, base, { ...repo, description: 'Imaging for clinics' }).copy.tagline, undefined);
});
test('editing copy asks for a new baseline', () => {
  assert.notEqual(copyHash({ ...copy, approach: 'New text.' }), base.copy);
});
test('README fallback reads the introduction, problem and approach, never the results', () => {
  const p = (w) => `${w} is a sentence long enough to count as real prose in this README, because short captions and badges are skipped on purpose.`;
  const r = readmeCopy(`# X\n\n${p('Intro')}\n\n## The problem\n\n${p('Pain')}\n\n## How it works\n\nSee docs.\n\n${p('Method')}\n\n## Results\n\n${p('Score')}\n`);
  assert.match(r.summary, /^Intro/);
  assert.match(r.problem, /^Pain/);
  assert.match(r.approach, /^Method/);
  assert.equal(r.outcome, undefined);
});
