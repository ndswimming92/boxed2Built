import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Play, RefreshCw } from 'lucide-react';
import OwnerVideo from '../../components/admin/yearInReview/OwnerVideo';
import QuoteNote from '../../components/admin/yearInReview/QuoteNote';
import RoadTripMap from '../../components/admin/yearInReview/RoadTripMap';
import SharePicture from '../../components/admin/yearInReview/SharePicture';
import ThankYouVideo from '../../components/admin/yearInReview/ThankYouVideo';
import YearCompareChart, { MonthTable } from '../../components/admin/yearInReview/YearCompareChart';
import YearStory from '../../components/admin/yearInReview/YearStory';
import { BadgePatch } from '../../components/admin/yearInReview/badges';
import { UnboxedYear } from '../../components/admin/yearInReview/graphics';
import { usePrivacyMode } from '../../contexts/PrivacyModeContext';
import { loadYearInReview, type YearInReviewData } from '../../services/yearInReviewService';
import { planRoadTrip } from '../../utils/roadTrip';
import {
  buildYearInReview,
  defaultReviewYear,
  percentChange,
  reviewYears,
  type Ranked,
} from '../../utils/yearInReview';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const whole = (value: number) => Math.round(value).toLocaleString('en-US');

interface StatProps {
  label: string;
  current: number | null;
  previous: number | null | undefined;
  previousYear: number;
  format: (value: number) => string;
  tone: string;
}

/** One headline number, with the year before right under it. */
function Stat({ label, current, previous, previousYear, format, tone }: StatProps) {
  const change = percentChange(current, previous);
  const Arrow = change !== null && change < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <div className={`rounded-2xl p-4 sm:p-5 ${tone}`}>
      <p className="text-sm font-semibold">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold sm:text-4xl">{current === null ? 'None yet' : format(current)}</p>
      {previous !== null && previous !== undefined && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm font-medium">
          {change !== null && Math.round(change) !== 0 && (
            <span className="flex items-center gap-0.5 font-bold">
              <Arrow className="h-4 w-4" aria-hidden="true" />
              {change > 0 ? '+' : ''}{Math.round(change)}%
            </span>
          )}
          <span>{format(previous)} in {previousYear}</span>
        </p>
      )}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <h2 className="font-display text-xl font-bold text-brand-navy-deep">{title}</h2>
      {note && <p className="mt-1 text-sm text-slate-600">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** This year's top five, each with how it did the year before. */
function TopList({ title, items, before, previousYear }: { title: string; items: Ranked[]; before: Ranked[] | null; previousYear: number }) {
  const lastYear = (name: string) => before?.find(item => item.name.toLowerCase() === name.toLowerCase())?.jobs ?? 0;
  return (
    <Section title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-slate-600">Nothing recorded for this year.</p>
      ) : (
        <ol className="space-y-3">
          {items.slice(0, 5).map((item, i) => (
            <li key={item.name} className="flex items-baseline gap-3">
              <span className="w-5 shrink-0 font-display text-xl font-bold text-brand-navy">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-3 font-semibold text-slate-900">
                  <span className="truncate">{item.name}</span>
                  <span className="shrink-0">{item.jobs} {item.jobs === 1 ? 'job' : 'jobs'}</span>
                </span>
                {before && <span className="text-sm text-slate-600">{lastYear(item.name)} in {previousYear}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

export default function YearInReviewPage() {
  const { privacyModeEnabled, maskFinancialValue } = usePrivacyMode();
  const [source, setSource] = useState<YearInReviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const recapRef = useRef<HTMLDivElement>(null);
  const shareRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    loadYearInReview()
      .then(loaded => { if (mounted) setSource(loaded); })
      .catch(err => {
        console.error('Error loading the year in review:', err);
        if (mounted) setError(err instanceof Error ? err.message : 'Something went wrong');
      });
    return () => { mounted = false; };
  }, [attempt]);

  const years = useMemo(() => (source ? reviewYears(source.jobs) : []), [source]);
  const year = pickedYear ?? defaultReviewYear(years);
  const review = useMemo(() => (source && year !== null ? buildYearInReview(source, year) : null), [source, year]);

  const trip = useMemo(() => (review ? planRoadTrip(review.current.cityVisits) : null), [review]);

  const money = useCallback((value: number) => maskFinancialValue(dollars.format(value)), [maskFinancialValue]);

  // Wait for the story to unmount: it hands back the page's scrolling and focus.
  const leaveStory = useCallback((target: React.RefObject<HTMLDivElement | null>) => {
    setPlaying(false);
    window.setTimeout(() => target.current?.scrollIntoView({ block: 'start' }), 0);
  }, []);
  const closeStory = useCallback(() => leaveStory(recapRef), [leaveStory]);
  const openShare = useCallback(() => leaveStory(shareRef), [leaveStory]);

  if (error) {
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center">
        <h1 className="text-lg font-semibold text-slate-900">Your year in review could not load</h1>
        <p className="mt-1 text-sm text-slate-600">{error}</p>
        <button
          type="button"
          onClick={() => { setError(null); setAttempt(n => n + 1); }}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-2 font-semibold text-white hover:bg-brand-navy-dark"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
        </button>
      </div>
    );
  }

  if (!source) {
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading your year in review</span>
        <div className="h-72 animate-pulse rounded-3xl bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map(i => <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-200" />)}
        </div>
      </div>
    );
  }

  if (!review) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-brand-navy-deep">Year in Review</h1>
        <p className="mt-2 text-slate-600">Your review will be ready here once you complete your first job.</p>
      </div>
    );
  }

  const { current, previous, previousStarted, sameMonths } = review;
  const lastYear = review.year - 1;
  const stat = { previousYear: lastYear };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="yr-cover grid items-center gap-6 overflow-hidden rounded-3xl bg-brand-navy-deep p-6 text-[#fff9ec] sm:p-10 md:grid-cols-2">
        <div className="order-2 md:order-1">
          <h1 className="font-display text-3xl font-bold text-balance sm:text-5xl">Your {review.year}, unboxed</h1>
          <p className="mt-3 text-lg">
            {current.jobs} {current.jobs === 1 ? 'job' : 'jobs'}, {current.customers} {current.customers === 1 ? 'customer' : 'customers'} and one very busy Allen key.
            {review.inProgress && ' The year is not over yet, so these numbers can still grow.'}
          </p>
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-gold px-6 py-3 text-lg font-bold text-brand-navy-deep hover:bg-brand-gold-light focus:outline-none focus-visible:ring-4 focus-visible:ring-white"
          >
            <Play className="h-5 w-5" fill="currentColor" aria-hidden="true" /> Play your {review.year}
          </button>
          {years.length > 1 && (
            <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Choose a year">
              {years.map(option => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={option === review.year}
                  onClick={() => setPickedYear(option)}
                  className={`rounded-lg px-4 py-2 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    option === review.year ? 'bg-[#fff9ec] text-brand-navy-deep' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          )}
        </div>
        <UnboxedYear key={review.year} year={review.year} className="order-1 mx-auto w-full max-w-[17rem] md:order-2 md:max-w-sm" />
      </header>

      <div ref={recapRef} className="scroll-mt-20 space-y-6">
        {previousStarted && (
          <p className="rounded-2xl bg-brand-gold-light px-5 py-4 text-brand-gold-dark">
            <strong>{lastYear} was a short year.</strong> Your first job was on {previousStarted}, so full-year growth looks bigger than it really is.
            {sameMonths && ' The same-dates comparison below is the fair one.'}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat {...stat} label="Money earned" current={current.revenue} previous={previous?.revenue} format={money} tone="bg-brand-gold text-brand-navy-deep" />
          <Stat {...stat} label="Jobs done" current={current.jobs} previous={previous?.jobs} format={whole} tone="bg-brand-teal-cta-hover text-white" />
          <Stat {...stat} label="Earned per paid hour" current={current.hourlyRate} previous={previous?.hourlyRate} format={money} tone="bg-[#a93a25] text-white" />
          <Stat {...stat} label="Hours given back" current={current.hours} previous={previous?.hours} format={whole} tone="bg-[#d9a066] text-[#2b1a0b]" />
          <Stat {...stat} label="Average paid job" current={current.averageJob} previous={previous?.averageJob} format={money} tone="bg-brand-navy text-white" />
          <Stat {...stat} label="Customers helped" current={current.customers} previous={previous?.customers} format={whole} tone="bg-[#fdf3e0] text-brand-navy-deep" />
          <Stat {...stat} label="Repeat customer jobs" current={current.returningJobs} previous={previous?.returningJobs} format={whole} tone="bg-[#fdf3e0] text-brand-navy-deep" />
          <Stat {...stat} label="Five-star reviews" current={current.fiveStarReviews} previous={previous?.fiveStarReviews} format={whole} tone="bg-[#fdf3e0] text-brand-navy-deep" />
        </div>

        {review.badges.length > 0 && (
          <Section title="Badges earned" note={`Every one comes from your ${review.year} numbers.`}>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-6 text-center sm:grid-cols-3 lg:grid-cols-5">
              {review.badges.map(badge => (
                <li key={badge.id}>
                  <BadgePatch id={badge.id} className="mx-auto w-28 drop-shadow-md" />
                  <p className="mt-2 font-bold text-slate-900">{badge.name}</p>
                  <p className="text-sm text-slate-600">{badge.detail}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {current.quotes.length > 0 && (
          <Section title="In their words" note={`What customers wrote in ${review.year}. Names are left off.`}>
            <div className="gap-8 pt-4 sm:columns-2">
              {current.quotes.map((quote, i) => (
                <div key={quote.id} className="break-inside-avoid px-1 pb-8 pt-4">
                  <QuoteNote quote={quote} tilt={i % 2 ? 1 : -1} />
                </div>
              ))}
            </div>
          </Section>
        )}

        {sameMonths && (
          <Section title="Same dates, both years" note={`${sameMonths.label} in ${lastYear} and in ${review.year}`}>
            <dl className="grid gap-4 sm:grid-cols-3">
              {([
                ['Money earned', 'revenue', money],
                ['Jobs done', 'jobs', whole],
                ['Hours worked', 'hours', whole],
              ] as const).map(([label, key, format]) => {
                const change = percentChange(sameMonths.current[key], sameMonths.previous[key]);
                return (
                  <div key={key} className="rounded-xl bg-slate-50 p-4">
                    <dt className="text-sm font-medium text-slate-600">{label}</dt>
                    <dd className="mt-1 text-2xl font-bold text-slate-900">{format(sameMonths.current[key])}</dd>
                    <dd className="mt-1 text-sm text-slate-700">
                      {format(sameMonths.previous[key])} in {lastYear}
                      {change !== null && ` (${change > 0 ? '+' : ''}${Math.round(change)}%)`}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </Section>
        )}

        <Section title="Month by month">
          <div className="grid gap-8 lg:grid-cols-2">
            <YearCompareChart title="Money earned" dataKey="revenue" current={current} previous={previous} formatValue={money} hideAxisValues={privacyModeEnabled} />
            <YearCompareChart title="Jobs done" dataKey="jobs" current={current} previous={previous} formatValue={whole} />
          </div>
          <MonthTable current={current} previous={previous} formatMoney={money} />
        </Section>

        {trip && (
          <Section
            title="Your road trip"
            note={`Every city you worked in during ${review.year}, in the order you first got there. Pins count the jobs and mark the city, not anyone's address.`}
          >
            <RoadTripMap key={review.year} trip={trip} replayable className="mx-auto h-[34rem] w-full max-w-3xl" />
            {trip.unmapped.length > 0 && (
              <p className="mt-3 text-sm text-slate-600">Not on the map yet: {trip.unmapped.join(', ')}.</p>
            )}
          </Section>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <TopList title="Top services" items={current.services} before={previous?.services ?? null} previousYear={lastYear} />
          <TopList title="Top cities" items={current.cities} before={previous?.cities ?? null} previousYear={lastYear} />
          <TopList title="How they found you" items={current.sources} before={previous?.sources ?? null} previousYear={lastYear} />
        </div>

        <Section
          title="What you kept"
          note="Money earned minus the subscriptions on your Burn Rate page, counted on their due dates from your first job on, at today's prices. Contractor pay, materials and other expenses are not included."
        >
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="py-2" />
                {previous && <th scope="col" className="py-2 text-right font-medium">{lastYear}</th>}
                <th scope="col" className="py-2 text-right font-medium">{review.year}</th>
              </tr>
            </thead>
            <tbody className="text-slate-800">
              <tr className="border-b border-slate-100">
                <th scope="row" className="py-2 font-normal">Money earned</th>
                {previous && <td className="py-2 text-right">{money(previous.revenue)}</td>}
                <td className="py-2 text-right">{money(current.revenue)}</td>
              </tr>
              {source.subscriptions
                .map(sub => ({
                  sub,
                  now: current.subscriptions.find(cost => cost.id === sub.id)?.total ?? 0,
                  then: previous?.subscriptions.find(cost => cost.id === sub.id)?.total ?? 0,
                }))
                .filter(row => row.now > 0 || row.then > 0)
                .sort((a, b) => b.now - a.now)
                .map(({ sub, now, then }) => (
                  <tr key={sub.id} className="border-b border-slate-100">
                    <th scope="row" className="py-2 font-normal">{sub.name}</th>
                    {previous && <td className="py-2 text-right">{then > 0 ? `-${money(then)}` : money(0)}</td>}
                    <td className="py-2 text-right">{now > 0 ? `-${money(now)}` : money(0)}</td>
                  </tr>
                ))}
              <tr className="font-bold text-slate-900">
                <th scope="row" className="py-3">Kept</th>
                {previous && <td className="py-3 text-right">{money(previous.revenue - previous.subscriptionTotal)}</td>}
                <td className="py-3 text-right">{money(current.revenue - current.subscriptionTotal)}</td>
              </tr>
            </tbody>
          </table>
        </Section>

        <div ref={shareRef} className="scroll-mt-20 space-y-6">
          {/* A new year or privacy setting starts over, so an old video is never left on show. */}
          <Section title="A thank-you video for customers">
            <ThankYouVideo key={review.year} review={review} contact={source.contact} />
          </Section>
          <Section title="Your story as a video">
            <OwnerVideo key={`${review.year}-${privacyModeEnabled}`} review={review} privacyMode={privacyModeEnabled} />
          </Section>
          <Section title="A picture to share">
            <SharePicture review={review} />
          </Section>
        </div>
      </div>

      {playing && <YearStory review={review} format={{ money }} onClose={closeStory} onShare={openShare} />}
    </div>
  );
}
