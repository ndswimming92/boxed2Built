import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  HEADING_MAX,
  SEARCH_CONSOLE_SCOPE,
  cleanDrafts,
  isPagePath,
  pageRegex,
  pickProperty,
  toSearchRows,
} from '../../supabase/functions/_shared/searchConsole.ts';
import { HEADING_MAX as APP_HEADING_MAX } from '../../src/utils/pageHeadings.ts';

test('the heading limit matches the app', () => assert.equal(HEADING_MAX, APP_HEADING_MAX));

test('Google sign-in asks for the permission the function checks', () => {
  const start = readFileSync('supabase/functions/google-business-oauth-start/index.ts', 'utf8');
  assert.ok(start.includes(SEARCH_CONSOLE_SCOPE));
});

test('prefers the domain property and skips unverified ones', () => {
  const entry = (siteUrl: string, permissionLevel = 'siteOwner') => ({ siteUrl, permissionLevel });
  assert.equal(
    pickProperty([entry('https://boxed2built.com/'), entry('sc-domain:boxed2built.com')]),
    'sc-domain:boxed2built.com',
  );
  assert.equal(pickProperty([entry('sc-domain:boxed2built.com', 'siteUnverifiedUser')]), null);
  assert.equal(pickProperty([entry('https://example.com/')]), null);
});

test('a page filter matches that page only', () => {
  const services = new RegExp(pageRegex('/services'));
  assert.ok(services.test('https://boxed2built.com/services'));
  assert.ok(services.test('https://www.boxed2built.com/services/'));
  assert.ok(!services.test('https://boxed2built.com/services/tv-mounting'));
  const home = new RegExp(pageRegex('/'));
  assert.ok(home.test('https://boxed2built.com/'));
  assert.ok(!home.test('https://boxed2built.com/about'));
});

test('only plain page paths are accepted', () => {
  for (const path of ['/', '/about', '/service-areas/franklin-tn']) assert.ok(isPagePath(path), path);
  for (const path of ['', 'about', '/.*', '/a|b', '//x', '/about/', null, 3]) assert.ok(!isPagePath(path), String(path));
});

test('searches are ordered by how often they were shown', () => {
  const rows = toSearchRows(
    [
      { keys: ['clicked'], clicks: 5, impressions: 10, position: 2.34 },
      { keys: ['seen'], clicks: 0, impressions: 90, position: 14.06 },
      { impressions: 500 },
    ],
    5,
  );
  assert.deepEqual(rows.map((row) => row.query), ['seen', 'clicked']);
  assert.equal(rows[1].position, 2.3);
  assert.deepEqual(toSearchRows(undefined, 5), []);
});

test('drafts that are too long, empty or already listed are dropped', () => {
  const drafts = cleanDrafts(
    [
      { heading: '  Dresser   Assembly ', reason: 'ok' },
      { heading: 'dresser assembly', reason: 'repeat' },
      { heading: 'On The List', reason: 'repeat' },
      { heading: 'x'.repeat(HEADING_MAX + 1), reason: 'long' },
      { heading: '', reason: 'empty' },
      null,
    ],
    ['On the list'],
  );
  assert.deepEqual(drafts, [{ heading: 'Dresser Assembly', reason: 'ok' }]);
  assert.deepEqual(cleanDrafts('nope', []), []);
});
