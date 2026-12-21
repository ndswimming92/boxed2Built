import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { HEADING_MAX, competingPages, liveHeadingFor, sameHeadings } from '../../src/utils/pageHeadings.ts';
import { PAGE_H1S } from '../../src/constants/pageH1s.ts';
import { SERVICE_LOCATIONS } from '../../src/constants/serviceLocations.ts';

test('a page without a live heading falls back to its own', () => {
  const live = [{ page_path: '/about', heading: ' Meet  us ' }, { page_path: '/faq', heading: ' ' }];
  assert.equal(liveHeadingFor(live, '/about'), 'Meet us');
  assert.equal(liveHeadingFor(live, '/faq'), null);
  assert.equal(liveHeadingFor(live, '/'), null);
  assert.equal(liveHeadingFor(undefined, '/'), null);
});

test('heading lists compare by content, not order', () => {
  const a = { page_path: '/', heading: 'A' };
  const b = { page_path: '/faq', heading: 'B' };
  assert.ok(sameHeadings([a, b], [b, a]));
  assert.ok(sameHeadings(undefined, []));
  assert.ok(!sameHeadings([a], [{ ...a, heading: 'C' }]));
});

test('finds other pages aimed at the same search', () => {
  const pages = [
    { path: '/', name: 'Home', current: 'Furniture Assembly in Spring Hill, TN' },
    { path: '/franklin', name: 'Franklin', current: 'Furniture Assembly in Franklin, TN' },
  ];
  const rivals = (heading: string, path: string) => competingPages(heading, path, pages).map((page) => page.name);
  assert.deepEqual(rivals('Professional Spring Hill Furniture Assembly Services', '/services'), ['Home']);
  assert.deepEqual(rivals('Furniture Assembly in Spring Hill, TN', '/'), []);
  assert.deepEqual(rivals('IKEA Furniture Assembly in Spring Hill, TN', '/services'), []);
});

test('every starting suggestion is for a real page, new, and short enough', () => {
  const builtIn = new Map<string, string>(Object.entries(PAGE_H1S));
  for (const page of SERVICE_LOCATIONS) builtIn.set(`/service-areas/${page.slug}`, page.h1);
  // Read as text: this file imports without an extension, which node cannot resolve.
  const services = readFileSync(new URL('../../src/constants/serviceLandingPages.ts', import.meta.url), 'utf8');
  const landing = [...services.matchAll(/^ {4}slug: '([^']+)',[\s\S]*?^ {4}h1: '([^']+)',/gm)];
  assert.ok(landing.length >= 4);
  for (const [, slug, h1] of landing) builtIn.set(`/services/${slug}`, h1);

  const sql = readFileSync(new URL('../../supabase/migrations/20261221225045_page_heading_options.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/^ {4}\('(\/[^']*)', '((?:[^']|'')+)', '/gm)].map((m) => [m[1], m[2].replace(/''/g, "'")]);
  const covered = new Set(rows.map(([path]) => path));
  for (const path of builtIn.keys()) assert.ok(covered.has(path), `${path} has no suggestion`);
  for (const [path, heading] of rows) {
    assert.ok(builtIn.has(path), `${path} is not a page`);
    assert.notEqual(heading, builtIn.get(path));
    assert.ok(heading.length <= HEADING_MAX);
  }
});
