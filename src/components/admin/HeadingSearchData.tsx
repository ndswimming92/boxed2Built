import { useEffect, useState } from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
import { startGoogleBusinessConnect } from '../../services/apiPlatformService';
import { draftHeadings, getHeadingSearches } from '../../services/headingSearchService';
import type { HeadingDraft, HeadingSearches } from '../../services/headingSearchService';

interface Props {
  path: string;
  slot: string;
  current: string;
  /** Headings already offered for this slot. */
  existing: string[];
  otherH1s: string[];
  busy: boolean;
  onAdd: (heading: string, reason: string) => Promise<boolean>;
}

const button =
  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const primary = `${button} bg-emerald-700 text-white hover:bg-emerald-800`;
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : 'Something went wrong');

/** The Google searches behind one page, and headings drafted from them. Mount with `key={path}`. */
export function HeadingSearchData({ path, slot, current, existing, otherH1s, busy, onAdd }: Props) {
  const [data, setData] = useState<HeadingSearches | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<{ slot: string; items: HeadingDraft[] } | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getHeadingSearches(path).then(
      (result) => !cancelled && setData(result),
      (cause) => !cancelled && setError(messageOf(cause)),
    );
    return () => {
      cancelled = true;
    };
  }, [path]);

  const connect = async () => {
    setWorking(true);
    setError(null);
    try {
      window.location.href = await startGoogleBusinessConnect();
    } catch (cause) {
      setError(messageOf(cause));
      setWorking(false);
    }
  };

  const suggest = async () => {
    setWorking(true);
    setError(null);
    setDrafts(null);
    try {
      setDrafts({ slot, items: await draftHeadings({ path, slot, current, existing, otherH1s }) });
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setWorking(false);
    }
  };

  const listed = new Set(existing.map((heading) => heading.toLowerCase()));
  const shown = drafts?.slot === slot ? drafts.items.filter((item) => !listed.has(item.heading.toLowerCase())) : null;

  return (
    <section aria-labelledby="heading-searches" className="mt-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 id="heading-searches" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <Search className="h-5 w-5 text-emerald-700" aria-hidden="true" />
        What people search on Google
      </h2>

      {!data && !error && (
        <p role="status" className="mt-2 text-sm text-slate-600">
          Loading searches…
        </p>
      )}

      {data?.connected === false && (
        <>
          <p className="mt-2 text-sm text-slate-600">
            Connect Search Console to see the searches that show this page and get headings based on them. You will sign in to
            Google again. Leave every box ticked, or YouTube and Business Profile will stop working.
          </p>
          <button type="button" className={`${primary} mt-3`} disabled={working} onClick={() => void connect()}>
            Connect Search Console
          </button>
        </>
      )}

      {data?.connected && (
        <>
          {data.searches.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">
              Google has no searches to report for this page in the last {data.days} days. Suggestions will use searches for the
              rest of your website.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-600">
                Searches that showed this page in the last {data.days} days. Position 1 is the top result.
              </p>
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-600">
                    <th scope="col" className="py-2 pr-2 font-medium">Search</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Shown</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Clicks</th>
                    <th scope="col" className="py-2 pl-2 text-right font-medium">Position</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-900">
                  {data.searches.map((row) => (
                    <tr key={row.query}>
                      <td className="py-2 pr-2 [overflow-wrap:anywhere]">{row.query}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{row.impressions.toLocaleString('en-US')}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{row.clicks.toLocaleString('en-US')}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{row.position}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <button type="button" className={`${primary} mt-4`} disabled={working || busy} onClick={() => void suggest()}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {working ? 'Writing suggestions…' : 'Suggest headings from searches'}
          </button>
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div aria-live="polite">
        {shown?.length === 0 && drafts?.items.length === 0 && (
          <p className="mt-3 text-sm text-slate-600">These searches do not point to a better heading right now.</p>
        )}
        {shown && shown.length > 0 && (
          <ul aria-label="Suggested headings" className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            {shown.map((item) => (
              <li key={item.heading} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{item.heading}</p>
                  <p className="mt-1 text-sm text-slate-600">{item.reason}</p>
                </div>
                <button
                  type="button"
                  className={`${secondary} shrink-0`}
                  disabled={busy}
                  aria-label={`Add ${item.heading} to list`}
                  onClick={() => void onAdd(item.heading, item.reason)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add to list
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
