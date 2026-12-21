import { useBusinessDataContext } from '../contexts/BusinessDataContext';
import { liveHeadingFor } from '../utils/pageHeadings';

/**
 * The H1 for a public page: the option set live under Admin > Page Headings,
 * or the page's built-in heading. The live one is part of the build-time
 * business data, so it is in the pre-rendered HTML, and it is refreshed in the
 * browser with the rest of that data.
 */
export function usePageH1(path: string, builtIn: string): string {
  return liveHeadingFor(useBusinessDataContext()?.data?.pageHeadings, path) ?? builtIn;
}
