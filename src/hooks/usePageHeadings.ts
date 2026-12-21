import { useBusinessDataContext } from '../contexts/BusinessDataContext';
import { liveHeadingFor } from '../utils/pageHeadings';

/**
 * Headings for a public page: the options set live under Admin > Page Headings,
 * or the page's built-in ones. Live ones are part of the build-time business
 * data, so they are in the pre-rendered HTML, and they are refreshed in the
 * browser with the rest of that data.
 */
export function usePageH1(path: string, builtIn: string): string {
  return liveHeadingFor(useBusinessDataContext()?.data?.pageHeadings, path, 'h1') ?? builtIn;
}

/** Section headings by section name, e.g. `usePageH2s('/about', PAGE_H2S['/about']).expect`. */
export function usePageH2s<Name extends string>(
  path: string,
  builtIn: Readonly<Record<Name, string>>,
): Record<Name, string> {
  const live = useBusinessDataContext()?.data?.pageHeadings;
  const result: Record<string, string> = {};
  for (const [name, text] of Object.entries<string>(builtIn)) {
    result[name] = liveHeadingFor(live, path, `h2:${name}`) ?? text;
  }
  return result as Record<Name, string>;
}
