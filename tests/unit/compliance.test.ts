import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AUDIT_QUESTION,
  CHECKLIST,
  HIPAA_QUESTION,
  buildLiveChecks,
  itemState,
  nextReview,
  summarizeStandard,
} from '../../src/utils/compliance.ts';
import type { ComplianceFacts, ItemRecord, ItemStatus } from '../../src/types/compliance.ts';

const NOW = new Date('2026-12-22T18:00:00Z');

const CLEAN: ComplianceFacts = {
  checked_at: '2026-12-22T18:00:00Z',
  tables_total: 10,
  tables_without_rls: 0,
  photos_public: false,
  photos_listable: false,
  photos_total: 5,
  documents_public: false,
  past_retention: { inquiries: 0, customers: 0, jobs: 0, invoices: 0, photos: 0 },
  admins: { total: 3, password_only: 0, with_passkey: 2 },
  privacy_requests: { open: 0, late: 0 },
  last_audit_entry_at: '2026-12-22T15:00:00Z',
};

const record = (item_key: string, status: ItemStatus, confirmed_at: string | null): ItemRecord => ({
  id: item_key,
  organization_id: 'org-1',
  item_key,
  status,
  note: null,
  confirmed_at,
  updated_at: NOW.toISOString(),
});

const byKey = (...rows: ItemRecord[]) => new Map(rows.map((row) => [row.item_key, row]));
const check = (facts: ComplianceFacts, key: string) => buildLiveChecks(facts, NOW).find((row) => row.key === key)!;
const item = (key: string) => CHECKLIST.find((row) => row.key === key)!;

test('a clean site passes every live check and offers no fixes', () => {
  const checks = buildLiveChecks(CLEAN, NOW);
  assert.ok(checks.every((row) => row.result === 'pass' && row.fix === null));
});

test('photos fail if the storage is public or can be listed, not only when both are true', () => {
  assert.equal(check({ ...CLEAN, photos_public: true }, 'photos').result, 'fail');
  assert.equal(check({ ...CLEAN, photos_listable: true }, 'photos').result, 'fail');
});

test('other problems are reported, and the worst come first', () => {
  const facts: ComplianceFacts = {
    ...CLEAN,
    photos_public: true,
    past_retention: { ...CLEAN.past_retention, jobs: 4, inquiries: 1 },
    admins: { total: 3, password_only: 1, with_passkey: 2 },
  };
  const checks = buildLiveChecks(facts, NOW);
  assert.deepEqual(checks.slice(0, 3).map((row) => row.result), ['fail', 'fail', 'warn']);
  assert.match(check(facts, 'retention').detail, /4 jobs, 1 inquiry\./);
});

test('a silent activity log is flagged', () => {
  assert.equal(check({ ...CLEAN, last_audit_entry_at: null }, 'activity-log').result, 'warn');
  assert.equal(check({ ...CLEAN, last_audit_entry_at: '2026-12-01T00:00:00Z' }, 'activity-log').result, 'warn');
});

test('a finished item becomes due again after its review period', () => {
  const access = item('access-review');
  assert.equal(itemState(access, undefined, NOW), 'not_started');
  assert.equal(itemState(access, record('access-review', 'done', '2026-11-01T00:00:00Z'), NOW), 'done');
  assert.equal(itemState(access, record('access-review', 'done', '2026-09-01T00:00:00Z'), NOW), 'due');
  assert.equal(itemState(access, record('access-review', 'done', null), NOW), 'due');
});

test('a monthly check on the 31st lands on the last day of a short month', () => {
  const due = nextReview(item('software-updates'), record('software-updates', 'done', '2026-01-31T12:00:00Z'));
  assert.equal(due?.toISOString().slice(0, 10), '2026-02-28');
});

test('HIPAA is not counted unless the owner says it applies', () => {
  const checks = buildLiveChecks(CLEAN, NOW);
  assert.equal(summarizeStandard('hipaa', checks, byKey(), NOW).headline, 'Probably does not apply');
  assert.equal(
    summarizeStandard('hipaa', checks, byKey(record(HIPAA_QUESTION, 'not_applicable', NOW.toISOString())), NOW).headline,
    'Does not apply',
  );
  const applies = summarizeStandard('hipaa', checks, byKey(record(HIPAA_QUESTION, 'done', NOW.toISOString())), NOW);
  assert.equal(applies.headline, 'Applies to you');
  assert.equal(applies.progress?.inPlace, checks.length);
});

test('with everything finished, no standard is called compliant or certified', () => {
  const everything = byKey(...CHECKLIST.map((row) => record(row.key, 'done', NOW.toISOString())));
  for (const standard of ['hipaa', 'soc2', 'iso27001'] as const) {
    const summary = summarizeStandard(standard, buildLiveChecks(CLEAN, NOW), everything, NOW);
    assert.equal(summary.progress?.inPlace, summary.progress?.total);
    assert.doesNotMatch(summary.headline, /compliant|^certified/i);
  }
});

test('overdue items do not count as in place, and items that do not apply are left out', () => {
  const checks = buildLiveChecks(CLEAN, NOW);
  const base = summarizeStandard('soc2', checks, byKey(), NOW).progress!;
  const overdue = summarizeStandard('soc2', checks, byKey(record('backups', 'done', '2025-01-01T00:00:00Z')), NOW).progress!;
  assert.deepEqual(overdue, base);
  const skipped = summarizeStandard(
    'soc2',
    checks,
    byKey(record('training', 'not_applicable', NOW.toISOString())),
    NOW,
  ).progress!;
  assert.deepEqual(skipped, { inPlace: base.inPlace, total: base.total - 1 });
});

test('no count is shown when the live checks did not load', () => {
  assert.equal(summarizeStandard('soc2', null, byKey(), NOW).progress, null);
});

test('checklist keys are unique and fit the database rule', () => {
  const keys = CHECKLIST.map((row) => row.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.every((key) => /^[a-z0-9-]{1,60}$/.test(key)));
  assert.ok(keys.includes(AUDIT_QUESTION));
});
