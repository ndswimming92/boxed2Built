import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isReviewStale,
  livePageUrl,
  ownerActions,
  pageScoreRows,
  parseCriteria,
  potentialGain,
  scoreChange,
  scoreGrade,
  sortReviews,
  sortSuggestions,
} from '../../src/utils/siteReview.ts';

test('a score gets a plain-word grade', () => {
  assert.equal(scoreGrade(95).label, 'Excellent');
  assert.equal(scoreGrade(82).label, 'Strong');
  assert.equal(scoreGrade(70).label, 'Good');
  assert.equal(scoreGrade(64).label, 'Fair');
  assert.equal(scoreGrade(40).label, 'Needs work');
});

test('the change is null on the first review', () => {
  assert.equal(scoreChange(80, null), null);
  assert.equal(scoreChange(80, 76), 4);
  assert.equal(scoreChange(70, 76), -6);
});

test('malformed rubric entries from the weekly run are dropped and scores are clamped', () => {
  const parsed = parseCriteria([
    { key: 'layout', label: 'Layout', weight: 15, score: 7, reason: 'Even spacing.' },
    { label: '', score: 5 },
    { label: 'Color', score: 14 },
    'nonsense',
    null,
  ]);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].score, 10);
  assert.deepEqual(parseCriteria({ not: 'an array' }), []);
});

test('pages pair up phone and desktop, weakest first', () => {
  const page = (path: string, device: 'mobile' | 'desktop', score: number) => ({
    id: `${path}-${device}`,
    organization_id: 'o',
    review_id: 'r',
    path,
    page_name: path,
    device,
    score,
    notes: null,
    created_at: '',
  });
  const rows = pageScoreRows([page('/', 'mobile', 80), page('/', 'desktop', 90), page('/faq', 'desktop', 60)]);
  assert.deepEqual(rows.map((row) => row.path), ['/faq', '/']);
  assert.equal(rows[1].mobile?.score, 80);
  assert.equal(rows[1].desktop?.score, 90);
  assert.equal(rows[0].mobile, null);
});

const suggestion = (key: string, gain: number, priority: 'high' | 'medium' | 'low', status = 'suggested') =>
  ({
    id: key,
    key,
    score_gain: gain,
    priority,
    effort: 'small',
    status,
    created_at: '2026-12-14T11:00:00Z',
  }) as never;

test('suggestions with the biggest gain come first', () => {
  const sorted = sortSuggestions([suggestion('a', 2, 'high'), suggestion('b', 5, 'low'), suggestion('c', 2, 'low')]);
  assert.deepEqual(sorted.map((item: { key: string }) => item.key), ['b', 'a', 'c']);
});

test('potential gain counts open suggestions only and never passes 100', () => {
  const items = [suggestion('a', 5, 'high'), suggestion('b', 4, 'low', 'dismissed'), suggestion('c', 3, 'low', 'done')];
  assert.equal(potentialGain(items, 80), 5);
  assert.equal(potentialGain(items, 98), 2);
});

test('the owner can approve, dismiss or undo, but not touch a change in a pull request', () => {
  assert.deepEqual(ownerActions('suggested'), ['approved', 'dismissed']);
  assert.deepEqual(ownerActions('approved'), ['suggested']);
  assert.deepEqual(ownerActions('pr_open'), []);
  assert.deepEqual(ownerActions('done'), []);
});

test('reviews sort newest first and go stale after ten days', () => {
  const sorted = sortReviews([
    { reviewed_on: '2026-12-07', created_at: '' },
    { reviewed_on: '2026-12-14', created_at: '' },
  ] as never);
  assert.equal((sorted[0] as { reviewed_on: string }).reviewed_on, '2026-12-14');
  assert.equal(isReviewStale('2026-12-14', '2026-12-21'), false);
  assert.equal(isReviewStale('2026-12-01', '2026-12-14'), true);
  assert.equal(isReviewStale(null, '2026-12-14'), false);
});

test('only site paths become links to the live site', () => {
  assert.equal(livePageUrl('/services'), 'https://boxed2built.com/services');
  assert.equal(livePageUrl('//evil.example'), null);
  assert.equal(livePageUrl('https://evil.example'), null);
  assert.equal(livePageUrl(null), null);
});
