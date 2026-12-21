import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { HEADING_MAX, competingPages, liveHeadingFor, sameHeadings } from '../../src/utils/pageHeadings.ts';
import { PAGE_H1S } from '../../src/constants/pageH1s.ts';
import { PAGE_H2S, cityPageH2s, landingPageH2s } from '../../src/constants/pageH2s.ts';
import { SERVICE_LOCATIONS } from '../../src/constants/serviceLocations.ts';

test('a page without a live heading falls back to its own', () => {
  const live = [{ page_path: '/about', slot: 'h1', heading: ' Meet  us ' }, { page_path: '/faq', slot: 'h1', heading: ' ' }];
  assert.equal(liveHeadingFor(live, '/about', 'h1'), 'Meet us');
  assert.equal(liveHeadingFor(live, '/faq', 'h1'), null);
  assert.equal(liveHeadingFor(live, '/', 'h1'), null);
  assert.equal(liveHeadingFor(live, '/about', 'h2:expect'), null);
  assert.equal(liveHeadingFor(undefined, '/', 'h1'), null);
});

test('heading lists compare by content, not order', () => {
  const a = { page_path: '/', slot: 'h1', heading: 'A' };
  const b = { page_path: '/faq', slot: 'h1', heading: 'B' };
  assert.ok(sameHeadings([a, b], [b, a]));
  assert.ok(sameHeadings(undefined, []));
  assert.ok(!sameHeadings([a], [{ ...a, heading: 'C' }]));
  assert.ok(!sameHeadings([a], [{ ...a, slot: 'h2:why' }]));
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

const migration = (name: string) =>
  readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8');
const text = "'((?:[^']|'')+)'";
const unquote = (value: string) => value.replace(/''/g, "'");

/** Every changeable heading on the site, as `path slot`, with its built-in wording. */
function builtInHeadings(): Map<string, string> {
  const all = new Map<string, string>();
  const add = (path: string, h1: string, sections: Readonly<Record<string, string>>) => {
    all.set(`${path} h1`, h1);
    for (const [name, heading] of Object.entries(sections)) all.set(`${path} h2:${name}`, heading);
  };
  const h2s: Partial<Record<string, Readonly<Record<string, string>>>> = PAGE_H2S;
  for (const [path, h1] of Object.entries(PAGE_H1S)) add(path, h1, h2s[path] ?? {});
  for (const page of SERVICE_LOCATIONS) add(`/service-areas/${page.slug}`, page.h1, cityPageH2s(page.city));
  // Read as text: this file imports without an extension, which node cannot resolve.
  const services = readFileSync(new URL('../../src/constants/serviceLandingPages.ts', import.meta.url), 'utf8');
  const landing = [
    ...services.matchAll(
      /^ {4}slug: '([^']+)',[\s\S]*?^ {4}h1: '([^']+)',[\s\S]*?pricingHeading: '([^']+)',[\s\S]*?showcase: \{\s*heading: '([^']+)'/gm,
    ),
  ];
  assert.equal(landing.length, 4);
  for (const [, slug, h1, pricingHeading, heading] of landing) {
    add(`/services/${slug}`, h1, landingPageH2s({ pricingHeading, showcase: { heading } }));
  }
  return all;
}

test('built-in headings are within the length limit', () => {
  for (const [key, heading] of builtInHeadings()) assert.ok(heading.length <= HEADING_MAX, `${key}: ${heading}`);
});

test('every changeable heading has a starting suggestion that is new and short enough', () => {
  const second = migration('20261221225853_page_heading_sections');
  const shorter = new Map(
    [...second.matchAll(new RegExp(`^ {4}\\('(/[^']*)', ${text}, ${text}, ${text}\\)`, 'gm'))]
      .filter((m) => !m[2].startsWith('h2:'))
      .map((m) => [unquote(m[2]), unquote(m[3])]),
  );
  assert.equal(shorter.size, 5);

  const rows = [
    ...[...migration('20261221225045_page_heading_options').matchAll(new RegExp(`^ {4}\\('(/[^']*)', ${text}, '`, 'gm'))].map(
      (m) => [`${m[1]} h1`, shorter.get(unquote(m[2])) ?? unquote(m[2])],
    ),
    ...[...second.matchAll(new RegExp(`^ {4}\\('(/[^']*)', '(h2:[a-z]+)', ${text}, '`, 'gm'))].map((m) => [
      `${m[1]} ${m[2]}`,
      unquote(m[3]),
    ]),
  ];

  const builtIn = builtInHeadings();
  const covered = new Set(rows.map(([key]) => key));
  for (const key of builtIn.keys()) assert.ok(covered.has(key), `${key} has no suggestion`);
  for (const [key, heading] of rows) {
    assert.ok(builtIn.has(key), `${key} is not a heading on the site`);
    assert.notEqual(heading, builtIn.get(key));
    assert.ok(heading.length <= HEADING_MAX, `${key}: ${heading}`);
  }
});
