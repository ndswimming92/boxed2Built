import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, AlertTriangle, ExternalLink, Heading1, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { HeadingSearchData } from '../../components/admin/HeadingSearchData';
import { HEADING_PAGE_GROUPS } from '../../constants/pageHeadingPages';
import {
  addHeadingOption,
  deleteHeadingOption,
  editHeadingOption,
  getHeadingOptions,
  setLiveHeading,
} from '../../services/pageHeadingService';
import type { PageHeadingOption } from '../../types/pageHeading';
import { HEADING_MAX, cleanHeading, competingPages } from '../../utils/pageHeadings';
import type { PageOnSite } from '../../utils/pageHeadings';

const ALL_PAGES = HEADING_PAGE_GROUPS.flatMap((group) => group.pages);
const SITE_URL = 'https://boxed2built.com';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const button =
  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const primary = `${button} bg-emerald-700 text-white hover:bg-emerald-800`;
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

function Warnings({ heading, path, slot, site }: { heading: string; path: string; slot: string; site: PageOnSite[] }) {
  // Sections on different pages can share wording; only main headings compete.
  const rivals = slot === 'h1' ? competingPages(heading, path, site) : [];
  const notes: string[] = [];
  if (rivals.length > 0) {
    notes.push(`Targets the same search as ${rivals.map((page) => page.name).join(', ')}, so the pages compete with each other.`);
  }
  return notes.map((note) => (
    <p key={note} className="mt-1.5 flex items-start gap-1.5 text-sm text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {note}
    </p>
  ));
}

interface Loaded {
  organizationId: string;
  options: PageHeadingOption[];
  error: string | null;
}

export function PageHeadingsView({ organizationId }: { organizationId: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [path, setPath] = useState('/');
  const [slot, setSlot] = useState('h1');
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (orgId: string): Promise<Loaded> => {
    try {
      return { organizationId: orgId, options: await getHeadingOptions(orgId), error: null };
    } catch (cause) {
      return {
        organizationId: orgId,
        options: [],
        error: cause instanceof Error ? cause.message : 'Failed to load the headings',
      };
    }
  }, []);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    void load(organizationId).then((result) => {
      if (!cancelled) setLoaded(result);
    });
    return () => {
      cancelled = true;
    };
  }, [organizationId, load]);

  const current = loaded && loaded.organizationId === organizationId ? loaded : null;
  const options = useMemo(() => current?.options ?? [], [current]);

  const site = useMemo<PageOnSite[]>(
    () =>
      ALL_PAGES.map((page) => ({
        path: page.path,
        name: page.name,
        current: options.find((option) => option.page_path === page.path && option.slot === 'h1' && option.is_live)?.heading ?? page.builtIn,
      })),
    [options],
  );

  if (!organizationId) return <p className="text-slate-600">Choose an organization to manage its page headings.</p>;
  if (!current) return <p role="status" className="py-12 text-center text-slate-600">Loading page headings…</p>;
  if (current.error) {
    return (
      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {current.error}
      </p>
    );
  }

  const page = ALL_PAGES.find((item) => item.path === path) ?? ALL_PAGES[0];
  const pageOptions = options.filter((option) => option.page_path === page.path && option.slot === slot);
  const original = slot === 'h1' ? page.builtIn : page.sections[slot.slice(3)];
  const live = pageOptions.find((option) => option.is_live) ?? null;
  const shown = live?.heading ?? original;
  const newHeading = cleanHeading(draft);

  const run = async (action: () => Promise<unknown>, done: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      const result = await load(organizationId);
      if (result.error) throw new Error(`Saved, but the list could not be refreshed. ${result.error}`);
      setLoaded(result);
      setNotice(done);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pick = (nextPath: string, nextSlot: string) => {
    setPath(nextPath);
    setSlot(nextSlot);
    setDraft('');
    setEditing(null);
    setError(null);
    setNotice(null);
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!newHeading) return;
    if (newHeading.toLowerCase() === original.toLowerCase()) {
      setError('That is already the original heading.');
      return;
    }
    if (await run(() => addHeadingOption(organizationId, page.path, slot, newHeading), 'Added to the list.')) setDraft('');
  };

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const text = cleanHeading(editing.text);
    if (!text) return;
    if (await run(() => editHeadingOption(organizationId, editing.id, text), 'Heading saved.')) setEditing(null);
  };

  const remove = (option: PageHeadingOption) => {
    if (!window.confirm(`Delete "${option.heading}" from the list?`)) return;
    void run(() => deleteHeadingOption(organizationId, option.id), 'Heading deleted.');
  };

  const goLive = (optionId: string | null) =>
    void run(() => setLiveHeading(organizationId, page.path, slot, optionId), `The heading on the ${page.name} page is changed.`);

  return (
    <div className="max-w-4xl">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold text-slate-900 sm:text-3xl">
        <Heading1 className="h-7 w-7 text-emerald-700" aria-hidden="true" />
        Page Headings
      </h1>
      <p className="mb-6 text-slate-600">
        Choose the main heading (H1) and section headings (H2) for each page on your website. Give a change four to six weeks before judging it
        in Google Search Console.
      </p>

      <label htmlFor="heading-page" className="mb-1.5 block text-sm font-medium text-slate-700">
        Page
      </label>
      <select
        id="heading-page"
        value={page.path}
        disabled={busy}
        onChange={(event) => pick(event.target.value, 'h1')}
        className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:ring-2 focus:ring-emerald-500 sm:max-w-md"
      >
        {HEADING_PAGE_GROUPS.map((group) => (
          <optgroup key={group.name} label={group.name}>
            {group.pages.map((item) => (
              <option key={item.path} value={item.path}>
                {item.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>

      <label htmlFor="heading-slot" className="mb-1.5 block text-sm font-medium text-slate-700">
        Heading
      </label>
      <select
        id="heading-slot"
        value={slot}
        disabled={busy}
        onChange={(event) => pick(page.path, event.target.value)}
        className="mb-6 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:ring-2 focus:ring-emerald-500 sm:max-w-md"
      >
        <option value="h1">Main heading (H1)</option>
        {Object.entries(page.sections).map(([name, text]) => (
          <option key={name} value={`h2:${name}`}>
            Section (H2): {text}
          </option>
        ))}
      </select>

      <section aria-label="Live now" className="mb-6 rounded-xl border-2 border-emerald-600 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-emerald-800">
            Live now
            {live?.went_live_at && ` since ${dateFormat.format(new Date(live.went_live_at))}`}
            {!live && ' (original heading)'}
          </p>
          <a
            href={`${SITE_URL}${page.path}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-emerald-800 underline"
          >
            View page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
        <p className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">{shown}</p>
        <Warnings heading={shown} path={page.path} slot={slot} site={site} />
        {slot === 'h1' && page.hasSubline && (
          <p className="mt-2 text-sm text-slate-600">The smaller line under this heading on the page stays the same.</p>
        )}
      </section>

      <div aria-live="polite">
        {notice && (
          <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>
        )}
      </div>
      {error && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <h2 className="mb-3 text-lg font-semibold text-slate-900">Options for this heading</h2>
      <ul className="mb-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {live && (
          <li aria-label={original} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{original}</p>
              <p className="mt-1 text-sm text-slate-600">The original heading.</p>
            </div>
            <button type="button" className={`${secondary} shrink-0`} disabled={busy} onClick={() => goLive(null)}>
              Go back to this
            </button>
          </li>
        )}
        {pageOptions.map((option) =>
          editing?.id === option.id ? (
            <li key={option.id} className="p-4">
              <form onSubmit={saveEdit}>
                <label htmlFor="edit-heading" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Edit heading
                </label>
                <input
                  id="edit-heading"
                  value={editing.text}
                  maxLength={HEADING_MAX}
                  autoFocus
                  onChange={(event) => setEditing({ id: option.id, text: event.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
                <Warnings heading={cleanHeading(editing.text)} path={page.path} slot={slot} site={site} />
                {option.is_live && (
                  <p className="mt-1.5 text-sm text-slate-600">This heading is live, so saving changes your website.</p>
                )}
                <div className="mt-3 flex gap-2">
                  <button type="submit" className={primary} disabled={busy || !cleanHeading(editing.text)}>
                    Save
                  </button>
                  <button type="button" className={secondary} disabled={busy} onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            </li>
          ) : (
            <li
              key={option.id}
              aria-label={option.heading}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{option.heading}</p>
                {option.reason && <p className="mt-1 text-sm text-slate-600">{option.reason}</p>}
                {!option.is_live && <Warnings heading={option.heading} path={page.path} slot={slot} site={site} />}
                {!option.is_live && option.went_live_at && (
                  <p className="mt-1 text-sm text-slate-600">
                    Last went live {dateFormat.format(new Date(option.went_live_at))}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {option.is_live ? (
                  <span className="rounded-lg bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900">Live</span>
                ) : (
                  <button type="button" className={primary} disabled={busy} onClick={() => goLive(option.id)}>
                    Make live
                  </button>
                )}
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  aria-label={`Edit ${option.heading}`}
                  onClick={() => setEditing({ id: option.id, text: option.heading })}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
                {!option.is_live && (
                  <button
                    type="button"
                    className={secondary}
                    disabled={busy}
                    aria-label={`Delete ${option.heading}`}
                    onClick={() => remove(option)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </li>
          ),
        )}
        {pageOptions.length === 0 && <li className="p-4 text-slate-600">No options yet. Add one below.</li>}
      </ul>

      <form onSubmit={add} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <label htmlFor="new-heading" className="mb-1.5 block text-sm font-medium text-slate-700">
          Add your own heading
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="new-heading"
            value={draft}
            maxLength={HEADING_MAX}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Service + city works well"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:ring-2 focus:ring-emerald-500"
          />
          <button type="submit" className={primary} disabled={busy || !newHeading}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add to list
          </button>
        </div>
        <p className="mt-1.5 text-sm text-slate-600">
          {draft.length} of {HEADING_MAX} characters. Google tends to cut titles off past that.
        </p>
        {newHeading && <Warnings heading={newHeading} path={page.path} slot={slot} site={site} />}
      </form>

      <HeadingSearchData
        key={page.path}
        path={page.path}
        slot={slot}
        current={shown}
        existing={[original, ...pageOptions.map((option) => option.heading)]}
        otherH1s={site.filter((item) => item.path !== page.path).map((item) => item.current)}
        busy={busy}
        onAdd={(heading, reason) =>
          run(() => addHeadingOption(organizationId, page.path, slot, heading, reason), 'Added to the list.')
        }
      />

      <p className="mt-4 text-sm text-slate-600">
        Visitors see a new heading within a few seconds of opening the page. It is written into the page file Google
        reads first the next time the website is published.
      </p>
    </div>
  );
}

export default function PageHeadingsPage() {
  const { currentOrganization } = useAuth();
  return <PageHeadingsView organizationId={currentOrganization?.id ?? null} />;
}
