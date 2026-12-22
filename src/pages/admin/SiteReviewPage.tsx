import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  ExternalLink,
  GitPullRequest,
  Laptop,
  ListChecks,
  Minus,
  Smartphone,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../contexts/AuthContext';
import {
  getSiteReviewPages,
  getSiteReviewSuggestions,
  getSiteReviews,
  updateSuggestion,
} from '../../services/siteReviewService';
import {
  AREA_LABELS,
  EFFORT_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  isReviewStale,
  livePageUrl,
  pageScoreRows,
  parseCriteria,
  potentialGain,
  scoreChange,
  scoreGrade,
  sortReviews,
  sortSuggestions,
} from '../../utils/siteReview';
import { toPoints } from '../../utils/grants';
import { centralToday, formatEndsOn, safeExternalUrl } from '../../utils/news';
import type {
  SiteReview,
  SiteReviewPage as SiteReviewPageRow,
  SiteReviewSuggestion,
  SuggestionStatus,
} from '../../types/siteReview';

const TABS: Array<{ status: SuggestionStatus; label: string; empty: string }> = [
  {
    status: 'suggested',
    label: 'Suggested',
    empty: 'No new suggestions. The weekly review adds them here every Monday morning.',
  },
  {
    status: 'approved',
    label: 'Approved',
    empty: 'Nothing approved. Approve a suggestion and it is made within about an hour (7am–10pm), then sent to you to check.',
  },
  {
    status: 'pr_open',
    label: 'Ready to merge',
    empty: 'Nothing waiting. Approved changes show up here with a link once they are made.',
  },
  { status: 'done', label: 'Done', empty: 'No changes merged yet.' },
  {
    status: 'dismissed',
    label: 'Dismissed',
    empty: 'Nothing dismissed. Dismissed suggestions are kept here so they are not suggested again.',
  },
];

const TONE_STYLES = {
  great: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  good: 'text-sky-700 bg-sky-50 border-sky-200',
  fair: 'text-amber-800 bg-amber-50 border-amber-200',
  poor: 'text-red-700 bg-red-50 border-red-200',
} as const;

const BAR_STYLES = {
  great: 'bg-emerald-500',
  good: 'bg-sky-500',
  fair: 'bg-amber-500',
  poor: 'bg-red-500',
} as const;

/** Plain-text points, one per line. Written by an automated review, so never treated as HTML. */
function Points({ text }: { text: string | null }) {
  const points = toPoints(text);
  if (points.length === 0) return null;
  if (points.length === 1) return <p className="text-sm leading-relaxed text-slate-700 wrap-break-word">{points[0]}</p>;
  return (
    <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed marker:text-slate-400 text-slate-700">
      {points.map((point, index) => (
        <li key={index} className="wrap-break-word">
          {point}
        </li>
      ))}
    </ul>
  );
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-slate-500">First review</span>;
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        No change
      </span>
    );
  }
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${up ? 'text-emerald-700' : 'text-red-700'}`}>
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {up ? '+' : ''}
      {value} since last review
    </span>
  );
}

function ScoreTile({
  label,
  score,
  previous,
  icon: Icon,
  large = false,
}: {
  label: string;
  score: number;
  previous: number | null;
  icon?: typeof Smartphone;
  large?: boolean;
}) {
  const grade = scoreGrade(score);
  return (
    <div className={`rounded-xl border p-4 sm:p-5 ${large ? TONE_STYLES[grade.tone] : 'bg-white border-slate-200'}`}>
      <p className="text-sm font-semibold flex items-center gap-1.5 text-slate-700">
        {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
        {label}
      </p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className={`${large ? 'text-5xl' : 'text-3xl'} font-bold tabular-nums text-slate-900`}>{score}</span>
        <span className="text-sm text-slate-500">/ 100</span>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold">{grade.label}</span>
        <Change value={scoreChange(score, previous)} />
      </p>
    </div>
  );
}

function SuggestionCard({
  item,
  saving,
  onSave,
}: {
  item: SiteReviewSuggestion;
  saving: boolean;
  onSave: (item: SiteReviewSuggestion, changes: { status?: SuggestionStatus; owner_note?: string | null }) => void;
}) {
  const [note, setNote] = useState(item.owner_note ?? '');
  const [editingNote, setEditingNote] = useState(false);
  const prUrl = safeExternalUrl(item.pr_url);
  const pageUrl = livePageUrl(item.page_path);
  const noteChanged = (note.trim() || null) !== (item.owner_note?.trim() || null);
  const canEditNote = item.status === 'suggested' || item.status === 'approved';

  return (
    <li className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5" aria-label={item.title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900 wrap-break-word">{item.title}</h3>
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
              {AREA_LABELS[item.area] ?? item.area}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
              {item.device === 'both' ? 'Phone & desktop' : item.device === 'mobile' ? 'Phone' : 'Desktop'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
              {PRIORITY_LABELS[item.priority]}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
              {EFFORT_LABELS[item.effort]}
            </span>
            {item.page_path &&
              (pageUrl ? (
                <a
                  href={pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 hover:bg-slate-200"
                >
                  {item.page_path}
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">{item.page_path}</span>
              ))}
          </p>
        </div>
        {item.score_gain > 0 && (
          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-sm font-bold border border-emerald-200">
            +{item.score_gain} pts
          </span>
        )}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">Why</h4>
          <Points text={item.why} />
        </section>
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">What to change</h4>
          <Points text={item.change} />
        </section>
      </div>

      {item.run_note && (
        <p className="mt-4 text-sm text-slate-600 bg-slate-50 rounded-lg p-3 wrap-break-word">
          <span className="font-semibold text-slate-700">Latest from the weekly review: </span>
          {item.run_note}
        </p>
      )}

      {canEditNote && (
        <div className="mt-4">
          {editingNote || item.owner_note ? (
            <>
              <label htmlFor={`note-${item.id}`} className="block text-xs font-semibold text-slate-600 mb-1">
                Your notes on how to do it (optional)
              </label>
              <textarea
                id={`note-${item.id}`}
                value={note}
                maxLength={2000}
                rows={2}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. Keep the navy, but use our gold for the button"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
              />
              {noteChanged && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onSave(item, { owner_note: note.trim() || null })}
                  className="mt-2 px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-50"
                >
                  Save note
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => setEditingNote(true)}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              Add a note on how you want it done
            </button>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {item.status === 'suggested' && (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(item, { status: 'approved', ...(noteChanged ? { owner_note: note.trim() || null } : {}) })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              Approve this change
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(item, { status: 'dismissed' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              Dismiss
            </button>
          </>
        )}
        {(item.status === 'approved' || item.status === 'dismissed') && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(item, { status: 'suggested' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Undo2 className="w-4 h-4" aria-hidden="true" />
            {item.status === 'approved' ? 'Undo approval' : 'Bring it back'}
          </button>
        )}
        {item.status === 'approved' && (
          <p className="text-sm text-slate-600">This change is made within about an hour (7am–10pm) and sent to you to merge.</p>
        )}
        {prUrl && (
          <a
            href={prUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800"
          >
            <GitPullRequest className="w-4 h-4" aria-hidden="true" />
            {item.status === 'pr_open' ? 'Review & merge on GitHub' : 'View the change on GitHub'}
          </a>
        )}
      </div>
    </li>
  );
}

interface Loaded {
  organizationId: string;
  reviews: SiteReview[];
  suggestions: SiteReviewSuggestion[];
  error: string | null;
}

interface LoadedPages {
  reviewId: string;
  rows: SiteReviewPageRow[];
  error: string | null;
}

export function SiteReviewView({ organizationId }: { organizationId: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadedPages, setLoadedPages] = useState<LoadedPages | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [tab, setTab] = useState<SuggestionStatus>('suggested');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(() => new Set());
  const today = centralToday();

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    Promise.all([getSiteReviews(organizationId), getSiteReviewSuggestions(organizationId)])
      .then(([reviews, suggestions]) => {
        if (!cancelled) setLoaded({ organizationId, reviews: sortReviews(reviews), suggestions, error: null });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setLoaded({
          organizationId,
          reviews: [],
          suggestions: [],
          error: cause instanceof Error ? cause.message : 'Failed to load the site review',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const current = loaded && loaded.organizationId === organizationId ? loaded : null;
  const loading = Boolean(organizationId) && !current;
  const error = current?.error ?? null;
  const reviews = useMemo(() => current?.reviews ?? [], [current]);
  const suggestions = useMemo(() => current?.suggestions ?? [], [current]);
  const selectedId = reviews.some((item) => item.id === pickedId) ? pickedId : reviews[0]?.id ?? null;

  useEffect(() => {
    if (!organizationId || !selectedId) return;
    let cancelled = false;
    getSiteReviewPages(organizationId, selectedId)
      .then((rows) => {
        if (!cancelled) setLoadedPages({ reviewId: selectedId, rows, error: null });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setLoadedPages({
          reviewId: selectedId,
          rows: [],
          error: cause instanceof Error ? cause.message : 'Failed to load the page scores',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId, selectedId]);

  const pagesForReview = loadedPages && loadedPages.reviewId === selectedId ? loadedPages : null;
  const pages = useMemo(() => pagesForReview?.rows ?? [], [pagesForReview]);
  const pagesError = pagesForReview?.error ?? null;

  const selectedIndex = reviews.findIndex((review) => review.id === selectedId);
  const review = selectedIndex >= 0 ? reviews[selectedIndex] : null;
  const previous = selectedIndex >= 0 ? reviews[selectedIndex + 1] ?? null : null;
  const criteria = useMemo(() => parseCriteria(review?.criteria), [review]);
  const pageRows = useMemo(() => pageScoreRows(pages), [pages]);

  const { counts, visible } = useMemo(() => {
    const tally: Record<SuggestionStatus, number> = { suggested: 0, approved: 0, pr_open: 0, done: 0, dismissed: 0 };
    for (const item of suggestions) tally[item.status] += 1;
    return { counts: tally, visible: sortSuggestions(suggestions.filter((item) => item.status === tab)) };
  }, [suggestions, tab]);

  const chartData = useMemo(
    () =>
      [...reviews].reverse().map((item) => ({
        day: formatEndsOn(item.reviewed_on) ?? item.reviewed_on,
        Overall: item.overall_score,
        Phone: item.mobile_score,
        Desktop: item.desktop_score,
      })),
    [reviews],
  );

  async function saveSuggestion(
    item: SiteReviewSuggestion,
    changes: { status?: SuggestionStatus; owner_note?: string | null },
  ) {
    if (!organizationId || savingIds.has(item.id)) return;
    setSaveError(null);
    setSavingIds((ids) => new Set(ids).add(item.id));
    try {
      const saved = await updateSuggestion(item.id, organizationId, changes);
      setLoaded((previous) =>
        previous && previous.organizationId === organizationId
          ? {
              ...previous,
              suggestions: previous.suggestions.map((candidate) => (candidate.id === saved.id ? saved : candidate)),
            }
          : previous,
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSavingIds((ids) => {
        const next = new Set(ids);
        next.delete(item.id);
        return next;
      });
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  const latest = reviews[0] ?? null;
  const stale = isReviewStale(latest?.reviewed_on ?? null, today);
  const tabInfo = TABS.find((candidate) => candidate.status === tab) ?? TABS[0];
  const gain = review ? potentialGain(suggestions, review.overall_score) : 0;

  return (
    <div className="max-w-5xl px-0">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-1 sm:mb-2">Site Design Review</h1>
        <p className="text-sm sm:text-base text-slate-600">
          A score out of 100 for how boxed2built.com looks on phones and computers, why it got that score, and
          what to change to raise it. Reviewed every Monday morning. Approve a change and it is made within
          about an hour and sent to you to merge.
        </p>
        {latest && !error && (
          <p className={`mt-2 inline-flex items-center gap-1.5 text-sm ${stale ? 'text-amber-700 font-medium' : 'text-slate-500'}`}>
            <CalendarClock className="w-4 h-4" aria-hidden="true" />
            Last reviewed {formatEndsOn(latest.reviewed_on)}
            {stale ? '. The weekly review has not run since, so this may be out of date.' : ''}
          </p>
        )}
        {organizationId && !error && review && (
          <div className="mt-4">
            <a
              href="#changes"
              onClick={(event) => {
                event.preventDefault();
                const heading = document.getElementById('changes');
                heading?.focus({ preventScroll: true });
                heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
            >
              <ListChecks className="w-4 h-4" aria-hidden="true" />
              Jump to suggested changes
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-lg flex items-start gap-3 bg-red-50 border border-red-200">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <p className="text-sm flex-1 text-red-800">{error}. Reload the page to try again.</p>
        </div>
      )}

      {!organizationId && (
        <div role="alert" className="mb-6 p-4 rounded-lg flex items-start gap-3 bg-amber-50 border border-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
          <p className="text-sm flex-1 text-amber-900">
            No organization is selected, so there is nothing to show. Sign out and back in, then try again.
          </p>
        </div>
      )}

      {organizationId && !error && !review && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <Sparkles className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm text-slate-600">
            No reviews yet. The first weekly review will appear here after it runs on Monday morning.
          </p>
        </div>
      )}

      {organizationId && !error && review && (
        <>
          {saveError && (
            <div role="alert" className="mb-4 p-3 rounded-lg flex items-start gap-3 bg-red-50 border border-red-200">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <p className="text-sm flex-1 text-red-800">{saveError}</p>
            </div>
          )}

          {reviews.length > 1 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <label htmlFor="review-pick" className="text-sm font-medium text-slate-700">
                Showing the review from
              </label>
              <select
                id="review-pick"
                value={review.id}
                onChange={(event) => setPickedId(event.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
              >
                {reviews.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    {formatEndsOn(item.reviewed_on)} ({item.overall_score}){index === 0 ? ' · latest' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <section aria-label="Scores" className="grid gap-3 sm:grid-cols-3 mb-4">
            <ScoreTile label="Overall" score={review.overall_score} previous={previous?.overall_score ?? null} large />
            <ScoreTile label="Phone" icon={Smartphone} score={review.mobile_score} previous={previous?.mobile_score ?? null} />
            <ScoreTile label="Desktop" icon={Laptop} score={review.desktop_score} previous={previous?.desktop_score ?? null} />
          </section>

          <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 mb-8">
            <h2 className="text-lg font-bold text-slate-900 wrap-break-word">{review.headline}</h2>
            <div className="mt-2">
              <Points text={review.summary} />
            </div>
            {review.score_change_note && (
              <p className="mt-3 text-sm text-slate-600">
                <span className="font-semibold text-slate-700">Since last week: </span>
                {review.score_change_note}
              </p>
            )}
            {gain > 0 && review.id === latest?.id && (
              <p className="mt-3 text-sm text-emerald-800 bg-emerald-50 rounded-lg p-3">
                Making the open suggestions below could add about <strong>{gain} points</strong>.
              </p>
            )}
            <p className="mt-3 text-xs text-slate-500">
              {review.pages_reviewed} pages reviewed on phone and desktop
              {review.source === 'local_build' ? ' from a build of the site code' : ' on the live site'}
              {review.commit_sha ? ` (version ${review.commit_sha.slice(0, 7)})` : ''}.
              {review.source_note ? ` ${review.source_note}` : ''}
            </p>
          </section>

          <section aria-labelledby="why-score" className="mb-8">
            <h2 id="why-score" className="text-xl font-bold text-slate-900 mb-1">
              Why this score
            </h2>
            <p className="mb-4 text-sm text-slate-600">
              Each part of the design is scored out of 10. The overall score weighs them by how much they matter to
              a customer deciding whether to book.
            </p>
            {criteria.length > 0 && (
              <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
                {criteria.map((criterion) => {
                  const tone = scoreGrade(criterion.score * 10).tone;
                  return (
                    <li key={criterion.key} className="p-4 sm:px-5 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-6">
                      <div className="mb-2 md:mb-0">
                        <p className="font-semibold text-slate-900 text-sm">{criterion.label}</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                            <div
                              className={`h-full rounded-full ${BAR_STYLES[tone]}`}
                              style={{ width: `${criterion.score * 10}%` }}
                            />
                          </div>
                          <span className="text-sm font-bold tabular-nums text-slate-800">{criterion.score}/10</span>
                        </div>
                        {criterion.weight > 0 && (
                          <p className="mt-1 text-xs text-slate-500">Counts for {criterion.weight}% of the score</p>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-slate-700 wrap-break-word">{criterion.reason}</p>
                    </li>
                  );
                })}
              </ul>
            )}
            {(review.strengths || review.weaknesses) && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {review.strengths && (
                  <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
                    <h3 className="text-sm font-semibold text-emerald-700 mb-2">What is working</h3>
                    <Points text={review.strengths} />
                  </div>
                )}
                {review.weaknesses && (
                  <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
                    <h3 className="text-sm font-semibold text-amber-700 mb-2">What is holding it back</h3>
                    <Points text={review.weaknesses} />
                  </div>
                )}
              </div>
            )}
          </section>

          <section aria-labelledby="changes" className="mb-8">
            <h2 id="changes" tabIndex={-1} className="scroll-mt-28 outline-hidden text-xl font-bold text-slate-900 flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-emerald-600" aria-hidden="true" />
              Suggested changes
            </h2>
            <p className="mt-1 mb-4 text-sm text-slate-600">
              Approve the ones you want. Within about an hour (checked hourly, 7am–10pm) each approved change is made
              as a draft pull request; it only goes live when you merge it on GitHub. Dismissed ideas are not
              suggested again.
            </p>
            <div className="mb-4 flex gap-1 sm:gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Suggestions by status">
              {TABS.map((candidate) => {
                const active = candidate.status === tab;
                return (
                  <button
                    key={candidate.status}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(candidate.status)}
                    className={`px-3 sm:px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                      active ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {candidate.label}
                    <span className="inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                      {counts[candidate.status]}
                    </span>
                  </button>
                );
              })}
            </div>
            {visible.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
                <ListChecks className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
                <p className="text-sm text-slate-600">{tabInfo.empty}</p>
              </div>
            ) : (
              <ul aria-label={`${STATUS_LABELS[tab]} changes`} className="space-y-3">
                {visible.map((item) => (
                  <SuggestionCard key={item.id} item={item} saving={savingIds.has(item.id)} onSave={saveSuggestion} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="page-scores" className="mb-8">
            <h2 id="page-scores" className="text-xl font-bold text-slate-900 mb-1">
              Page by page
            </h2>
            <p className="mb-4 text-sm text-slate-600">Weakest pages first.</p>
            {pagesError ? (
              <p role="alert" className="text-sm text-red-700">{pagesError}</p>
            ) : pageRows.length === 0 ? (
              <p className="text-sm text-slate-600">No page scores were saved with this review.</p>
            ) : (
              <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
                {pageRows.map((row) => {
                  const url = livePageUrl(row.path);
                  return (
                    <li key={row.path} className="p-4 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 text-sm">
                          {row.page_name}{' '}
                          {url ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-normal text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
                            >
                              {row.path}
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="font-normal text-slate-500">{row.path}</span>
                          )}
                        </p>
                        <div className="flex gap-2">
                          {(['mobile', 'desktop'] as const).map((device) => {
                            const page = row[device];
                            if (!page) return null;
                            const tone = scoreGrade(page.score).tone;
                            const Icon = device === 'mobile' ? Smartphone : Laptop;
                            return (
                              <span
                                key={device}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-sm font-bold tabular-nums ${TONE_STYLES[tone]}`}
                                title={device === 'mobile' ? 'Phone' : 'Desktop'}
                              >
                                <Icon className="w-3.5 h-3.5" aria-label={device === 'mobile' ? 'Phone' : 'Desktop'} />
                                {page.score}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      {(row.mobile?.notes || row.desktop?.notes) && (
                        <div className="mt-2 grid gap-2 md:grid-cols-2 text-sm text-slate-600">
                          {row.mobile?.notes && (
                            <p className="wrap-break-word">
                              <span className="font-semibold text-slate-700">Phone: </span>
                              {row.mobile.notes}
                            </p>
                          )}
                          {row.desktop?.notes && (
                            <p className="wrap-break-word">
                              <span className="font-semibold text-slate-700">Desktop: </span>
                              {row.desktop.notes}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {chartData.length > 1 && (
            <section aria-labelledby="score-trend" className="mb-8">
              <h2 id="score-trend" className="text-xl font-bold text-slate-900 mb-4">
                Score over time
              </h2>
              <div className="bg-white rounded-xl border border-slate-200 p-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="Overall" stroke="#059669" strokeWidth={3} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="Phone" stroke="#0284c7" strokeWidth={2} dot={{ r: 2 }} />
                    <Line type="monotone" dataKey="Desktop" stroke="#64748b" strokeWidth={2} dot={{ r: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <p className="text-xs text-slate-500">
            Scores are a design judgment made from screenshots against the same rubric each week, not a measured
            statistic. Nothing reaches the live site until you merge it on GitHub.
          </p>
        </>
      )}
    </div>
  );
}

export default function SiteReviewPage() {
  const { currentOrganization } = useAuth();
  return <SiteReviewView organizationId={currentOrganization?.id ?? null} />;
}
