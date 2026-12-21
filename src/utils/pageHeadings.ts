import type { LivePageHeading } from '../types/pageHeading';

/**
 * Longest allowed H1 or H2. Google sets no character limit for headings, but it
 * often uses the H1 as the result title and cuts titles off at around 60
 * characters. The database has the same limit.
 */
export const HEADING_MAX = 60;

export function cleanHeading(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function liveHeadingFor(headings: LivePageHeading[] | undefined, path: string, slot: string): string | null {
  const found = headings?.find((item) => item.page_path === path && item.slot === slot);
  return (found && cleanHeading(found.heading)) || null;
}

/** Same headings on the same pages, whatever order they came back in. */
export function sameHeadings(a: LivePageHeading[] | undefined, b: LivePageHeading[] | undefined): boolean {
  const key = (list: LivePageHeading[] | undefined) =>
    JSON.stringify((list ?? []).map((item) => [item.page_path, item.slot, item.heading]).sort());
  return key(a) === key(b);
}

// Words that do not change what a heading is about.
const FILLER = new Set(['a', 'an', 'and', 'the', 'in', 'of', 'for', 'near', 'our', 'your', 'service', 'services', 'professional', 'local', 'tn']);

function topicKey(heading: string): string {
  const words = heading.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u);
  return [...new Set(words.filter((word) => word && !FILLER.has(word)))].sort().join(' ');
}

export interface PageOnSite {
  path: string;
  name: string;
  /** The H1 visitors see right now. */
  current: string;
}

/** Other pages whose H1 targets the same words, so they compete in Google for one search. */
export function competingPages(heading: string, path: string, pages: PageOnSite[]): PageOnSite[] {
  const key = topicKey(heading);
  if (!key) return [];
  return pages.filter((page) => page.path !== path && topicKey(page.current) === key);
}
