import test from 'node:test';
import assert from 'node:assert/strict';
import {
  originalText, planReviewSync, publicName, reviewAlertEmail, type GoogleReview, type StoredReview,
} from '../../supabase/functions/_shared/googleReviews.ts';

const NOW = new Date('2026-12-29T12:00:00Z');
const google = (over: Partial<GoogleReview> = {}): GoogleReview => ({
  reviewId: 'g1',
  reviewer: { displayName: 'Cathy Hill' },
  starRating: 'FIVE',
  comment: 'Great work!',
  createTime: '2026-04-13T02:00:00Z',
  ...over,
});
const stored = (over: Partial<StoredReview> = {}): StoredReview => ({
  id: 'r1',
  author_name: 'Cathy H.',
  review_body: 'Great work!',
  rating_value: 5,
  date_published: '2026-04-12',
  source: 'manual',
  is_active: true,
  google_review_id: null,
  google_synced_at: null,
  google_removed_at: null,
  google_reply: null,
  google_replied_at: null,
  ...over,
});
const synced = (over: Partial<StoredReview> = {}) =>
  stored({ source: 'google', google_review_id: 'g1', google_synced_at: '2026-12-29T11:00:00Z', ...over });

test('names are shortened the way the site shows them', () => {
  assert.equal(publicName({ displayName: 'Cathy Ann hill' }), 'Cathy H.');
  assert.equal(publicName({ displayName: 'Cathy' }), 'Cathy');
  assert.equal(publicName({ displayName: 'A Person', isAnonymous: true }), 'Google user');
  assert.equal(publicName(undefined), 'Google user');
});

test('only the words the customer wrote are kept', () => {
  assert.equal(originalText('(Translated by Google) Good\n\n(Original)\nBueno'), 'Bueno');
  assert.equal(originalText('Good\n\n(Translated by Google)\nBueno'), 'Good');
  assert.equal(originalText(undefined), '');
});

test('a new review is added, dated by the day in Tennessee', () => {
  const plan = planReviewSync([google()], [], true, NOW);
  assert.deepEqual(plan.inserts, [{
    google_review_id: 'g1', author_name: 'Cathy H.', review_body: 'Great work!', rating_value: 5, date_published: '2026-04-12',
    google_reply: null, google_replied_at: null,
  }]);
});

test('a hand-typed review is linked, not doubled', () => {
  for (const row of [
    stored({ author_name: 'C. Hill', review_body: 'great  work' }),
    stored({ review_body: 'Typed in differently' }),
  ]) {
    const plan = planReviewSync([google()], [row], true, NOW);
    assert.equal(plan.inserts.length, 0);
    assert.equal(plan.updates[0].id, 'r1');
    assert.equal(plan.updates[0].changes.google_review_id, 'g1');
    assert.deepEqual(plan.unmatched, []);
  }
});

test('two reviewers with the same short name each get their own review', () => {
  const plan = planReviewSync(
    [google({ reviewId: 'g2', reviewer: { displayName: 'Cathy Howe' }, comment: 'Second' }), google()],
    [stored()], true, NOW,
  );
  assert.equal(plan.updates[0].changes.google_review_id, 'g1');
  assert.deepEqual(plan.inserts.map((r) => r.google_review_id), ['g2']);
});

test('a sign-off comment is never taken for a Google review', () => {
  const plan = planReviewSync([google()], [stored({ source: 'job_completion' })], true, NOW);
  assert.equal(plan.inserts.length, 1);
  assert.deepEqual(plan.unmatched, []);
});

test('an unchanged review is left alone, and an edited one follows Google', () => {
  assert.deepEqual(planReviewSync([google()], [synced()], true, NOW).updates, []);
  const [update] = planReviewSync([google({ starRating: 'TWO', comment: 'Changed' })], [synced()], true, NOW).updates;
  assert.equal(update.changes.rating_value, 2);
  assert.equal(update.changes.review_body, 'Changed');
  assert.ok(!('is_active' in update.changes), 'a review the owner hid stays hidden');
});

test('a review gone from Google is hidden, then deleted 30 days after it was last seen', () => {
  assert.deepEqual(planReviewSync([], [synced()], true, NOW).hide, ['r1']);
  const hidden = { is_active: false, google_removed_at: '2026-12-20T00:00:00Z' };
  const recent = planReviewSync([], [synced({ ...hidden, google_synced_at: '2026-12-19T00:00:00Z' })], true, NOW);
  assert.deepEqual([recent.hide, recent.remove], [[], []]);
  assert.deepEqual(planReviewSync([], [synced({ ...hidden, google_synced_at: '2026-11-01T00:00:00Z' })], true, NOW).remove, ['r1']);
  // Back on Google: shown again.
  assert.equal(planReviewSync([google()], [synced(hidden)], true, NOW).updates[0].changes.is_active, true);
});

test('a review the owner hid is never marked as hidden by the sync, so it cannot come back', () => {
  const plan = planReviewSync([], [synced({ is_active: false })], true, NOW);
  assert.deepEqual([plan.hide, plan.remove], [[], []]);
  assert.deepEqual(planReviewSync([google()], [synced({ is_active: false })], true, NOW).updates, []);
});

test('replies follow Google, but one just sent is not wiped', () => {
  const reviewReply = { comment: 'Thank you!', updateTime: '2026-04-14T00:00:00Z' };
  const [update] = planReviewSync([google({ reviewReply })], [synced()], true, NOW).updates;
  assert.equal(update.changes.google_reply, 'Thank you!');
  const sent = { google_reply: 'New', google_replied_at: '2026-12-29T11:59:00Z' };
  assert.deepEqual(planReviewSync([google()], [synced(sent)], true, NOW).updates, []);
  const old = { google_reply: 'Old', google_replied_at: '2026-10-01T00:00:00Z' };
  assert.equal(planReviewSync([google()], [synced(old)], true, NOW).updates[0].changes.google_reply, null);
});

test('a partial list from Google hides and deletes nothing', () => {
  const plan = planReviewSync([], [synced(), synced({ id: 'r2', google_removed_at: '2026-01-01T00:00:00Z' })], false, NOW);
  assert.deepEqual([plan.hide, plan.remove, plan.unmatched], [[], [], []]);
});

test('the alert email escapes what a stranger wrote', () => {
  const [review] = planReviewSync([google({ comment: '<img src=x>', starRating: 'ONE' })], [], true, NOW).inserts;
  const email = reviewAlertEmail([review], 'https://example.com');
  assert.equal(email.subject, 'New 1-star Google review from Cathy H.');
  assert.ok(!email.html.includes('<img'));
});
