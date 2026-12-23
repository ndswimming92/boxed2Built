/* eslint-disable react-refresh/only-export-components -- the slide list and the slides it is made of belong together */
import type { ReactNode } from 'react';
import { Home, RotateCcw, Share2, Star } from 'lucide-react';
import { jobsPerBox, percentChange, type Ranked, type YearInReview } from '../../../utils/yearInReview';
import { biggestFan, plural, receiptLines, sameMonthsVerdict, upOrDown, whole, type ReviewFormat } from '../../../utils/yearInReviewText';
import { planRoadTrip } from '../../../utils/roadTrip';
import { roadTripSeconds } from '../../../utils/roadTripDrawing';
import { MAX_QUOTES, quoteSeconds, type Quote } from '../../../utils/yearInReviewQuotes';
import CountUp from './CountUp';
import QuoteNote from './QuoteNote';
import RoadTripMap from './RoadTripMap';
import { BadgeGrid } from './badges';
import { BoxPile, BuilderTool, Logo, TapeMeasure, UnboxedYear } from './graphics';

export type SlideFormat = ReviewFormat;

interface SlideProps {
  review: YearInReview;
  format: SlideFormat;
  onClose: () => void;
  onShare: () => void;
  onReplay: () => void;
  paused: boolean;
}

export interface Slide {
  id: string;
  tone: 'navy' | 'gold' | 'teal' | 'kraft' | 'cream' | 'brick';
  /** How long it stays up before moving on. 7 when not given. */
  seconds?: number;
  render: (props: SlideProps) => ReactNode;
}

/** The shipping-label sticker each slide opens with. */
function Label({ children }: { children: ReactNode }) {
  return (
    <p className="yr-rise yr-ink-bg mb-4 inline-block self-start -rotate-2 rounded-sm px-3 py-1 text-sm font-bold">{children}</p>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <h2 className="yr-rise yr-title font-display font-bold text-balance">{children}</h2>;
}

function Note({ children, delay = 0.9 }: { children: ReactNode; delay?: number }) {
  return (
    <p className="yr-rise mt-5 text-base font-medium sm:text-lg" style={{ animationDelay: `${delay}s` }}>
      {children}
    </p>
  );
}

function Huge({ value, format }: { value: number; format: (value: number) => string }) {
  return (
    <p className="yr-huge yr-accent my-3 font-display font-bold">
      <CountUp value={value} format={format} />
    </p>
  );
}

function RankedSlide({ label, title, items }: { label: string; title: ReactNode; items: Ranked[] }) {
  const top = items.slice(0, 5);
  return (
    <>
      <Label>{label}</Label>
      <Title>{title}</Title>
      <ol className="mt-6 space-y-3">
        {top.map((item, i) => (
          <li key={item.name} className="yr-rise flex items-center gap-4" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
            <span className="yr-accent w-9 shrink-0 font-display text-4xl font-bold">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-lg font-bold sm:text-xl">{item.name}</span>
                <span className="shrink-0 text-sm font-semibold">{plural(item.jobs, 'job')}</span>
              </span>
              <span className="yr-soft mt-1.5 block h-2 rounded-full">
                <span
                  className="yr-accent-bg yr-grow-x block h-full rounded-full"
                  style={{ width: `${(item.jobs / top[0].jobs) * 100}%`, animationDelay: `${0.4 + i * 0.15}s` }}
                />
              </span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function Cover({ review }: SlideProps) {
  return (
    <div className="text-center">
      <UnboxedYear year={review.year} className="mx-auto w-[min(100%,48vh)] max-w-sm" />
      <h2 className="yr-rise yr-title mt-6 font-display font-bold" style={{ animationDelay: '0.8s' }}>
        Your {review.year}, unboxed
      </h2>
      <p className="yr-rise mt-3 text-lg font-medium" style={{ animationDelay: '1s' }}>
        {review.inProgress ? 'Here is what you have built so far.' : 'Here is what you built.'}
      </p>
    </div>
  );
}

function Jobs({ review }: SlideProps) {
  const { current, previous } = review;
  const perBox = jobsPerBox(Math.max(current.jobs, previous?.jobs ?? 0));
  const more = previous ? current.jobs - previous.jobs : 0;
  return (
    <>
      <Label>Jobs done</Label>
      <Title>You finished</Title>
      <Huge value={current.jobs} format={whole} />
      <Title>{current.jobs === 1 ? 'job' : 'jobs'}</Title>
      <div className={`mt-6 grid items-end gap-4 ${previous ? 'grid-cols-[1fr_1.6fr]' : ''}`}>
        {previous && (
          <div>
            <BoxPile count={previous.jobs} perBox={perBox} faded />
            <p className="mt-2 text-center text-sm font-bold">{previous.year}: {whole(previous.jobs)}</p>
          </div>
        )}
        <div>
          <BoxPile count={current.jobs} perBox={perBox} />
          <p className="mt-2 text-center text-sm font-bold">{current.year}: {whole(current.jobs)}</p>
        </div>
      </div>
      <Note>
        {more > 0 && `That is ${whole(more)} more than ${previous!.year}. `}
        {perBox === 1 ? 'One box for every job.' : `Each box is ${perBox} jobs.`}
      </Note>
    </>
  );
}

function Money({ review, format }: SlideProps) {
  const { current, previous, previousStarted } = review;
  const change = percentChange(current.revenue, previous?.revenue);
  const top = Math.max(current.revenue, previous?.revenue ?? 0);
  const years = previous ? [previous, current] : [current];
  return (
    <>
      <Label>Money earned</Label>
      <Title>You brought in</Title>
      <Huge value={current.revenue} format={format.money} />
      <div className="mt-4 space-y-3">
        {years.map((year, i) => (
          <div key={year.year}>
            <p className="mb-1 flex justify-between text-sm font-bold">
              <span>{year.year}</span>
              <span>{format.money(year.revenue)}</span>
            </p>
            <div className="yr-soft h-6 rounded-r-md">
              <div
                className={`yr-grow-x h-full rounded-r-md ${year === current ? 'yr-accent-bg' : 'yr-ink-bg'}`}
                style={{ width: `${top > 0 ? (year.revenue / top) * 100 : 0}%`, animationDelay: `${0.3 + i * 0.3}s` }}
              />
            </div>
          </div>
        ))}
      </div>
      {change !== null && previous && (
        <Note>
          {upOrDown(change)} compared with {previous.year}.
          {previousStarted && ` Keep in mind your first job was on ${previousStarted}, so ${previous.year} was a short year.`}
          {previousStarted && review.sameMonths && ' Next up, a fairer match.'}
        </Note>
      )}
    </>
  );
}

function SameMonths({ review, format }: SlideProps) {
  const same = review.sameMonths!;
  const change = percentChange(same.current.revenue, same.previous.revenue) ?? 0;
  const top = Math.max(same.current.revenue, same.previous.revenue, 1);
  return (
    <>
      <Label>Fair and square</Label>
      <Title>{sameMonthsVerdict(change)} over the same dates</Title>
      <p className="yr-rise mt-2 text-lg font-semibold" style={{ animationDelay: '0.2s' }}>{same.label}, both years</p>
      <div className="mt-8 space-y-8">
        {[
          { year: review.year - 1, ...same.previous },
          { year: review.year, ...same.current },
        ].map((row, i) => (
          <div key={row.year}>
            <p className="mb-2 flex items-baseline justify-between gap-3">
              <span className="font-display text-2xl font-bold">{row.year}</span>
              <span className="text-base font-bold">{format.money(row.revenue)} from {plural(row.jobs, 'job')}</span>
            </p>
            <TapeMeasure share={row.revenue / top} delay={0.3 + i * 0.4} />
          </div>
        ))}
      </div>
      <Note delay={1.2}>{upOrDown(change)} in money earned over the same stretch.</Note>
    </>
  );
}

function BestMonth({ review, format }: SlideProps) {
  const { months, bestMonth } = review.current;
  const top = bestMonth!.revenue;
  return (
    <>
      <Label>Biggest month</Label>
      <Title>{bestMonth!.fullLabel} was your heavyweight</Title>
      <Huge value={top} format={format.money} />
      <div className="mt-4 flex h-[22vh] max-h-48 items-end gap-1.5" aria-hidden="true">
        {months.map((month, i) => (
          <span key={month.month} className="flex h-full flex-1 flex-col justify-end">
            <span
              className={`yr-grow-y block rounded-t-md ${month === bestMonth ? 'yr-accent-bg' : 'yr-soft'}`}
              style={{ height: `${Math.max(2, (month.revenue / top) * 100)}%`, animationDelay: `${0.2 + i * 0.06}s` }}
            />
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-center text-xs font-bold" aria-hidden="true">
        {months.map(month => <span key={month.month} className="flex-1">{month.label[0]}</span>)}
      </div>
      <Note>{plural(bestMonth!.jobs, 'job')} finished that month.</Note>
    </>
  );
}

function HourlyRate({ review, format }: SlideProps) {
  const { current, previous } = review;
  const change = percentChange(current.hourlyRate, previous?.hourlyRate);
  return (
    <>
      <Label>Worth your time</Label>
      <Title>Every paid hour earned you</Title>
      <div className="relative mx-auto my-6 flex aspect-square w-[min(68vw,36vh)] items-center justify-center">
        <svg viewBox="0 0 100 100" className="yr-spin-in absolute inset-0 h-full w-full" aria-hidden="true">
          <polygon points="50,2 92,26 92,74 50,98 8,74 8,26" fill="var(--yr-accent)" />
          <circle cx="50" cy="50" r="34" fill="none" stroke="var(--yr-bg)" strokeWidth="1.5" />
        </svg>
        <p className="relative font-display text-[min(15vw,8.5vh)] font-bold" style={{ color: 'var(--yr-bg)' }}>
          <CountUp value={current.hourlyRate!} format={format.money} />
        </p>
      </div>
      {change !== null && previous && (
        <Note>
          {upOrDown(change)} from {format.money(previous.hourlyRate!)} in {previous.year}.
        </Note>
      )}
    </>
  );
}

function Hours({ review }: SlideProps) {
  const { hours, hoursPerJob } = review.current;
  const movies = Math.floor(hours / 2);
  return (
    <>
      <Label>Time given back</Label>
      <Title>Your customers got back</Title>
      <Huge value={hours} format={whole} />
      <Title>hours they did not spend hunting for screw F</Title>
      <Note>
        {movies > 1 && `That is about ${whole(movies)} movie nights. `}
        {hoursPerJob !== null && `Your average job took ${hoursPerJob.toFixed(1)} hours.`}
      </Note>
    </>
  );
}

const MAX_HOUSES = 60;

function Customers({ review }: SlideProps) {
  const { jobs, customers, returningJobs, topCustomerJobs, fiveStarReviews } = review.current;
  return (
    <>
      <Label>Your people</Label>
      <Title>
        You helped {plural(customers, 'customer')}
        {returningJobs > 0 && `, and ${returningJobs} of your ${jobs} jobs were repeat business`}
      </Title>
      {jobs <= MAX_HOUSES && (
        <div className="mt-6 flex flex-wrap gap-2" aria-hidden="true">
          {Array.from({ length: jobs }, (_, i) => (
            <Home
              key={i}
              className={`yr-pop h-8 w-8 ${i < returningJobs ? 'yr-accent' : 'opacity-40'}`}
              fill={i < returningJobs ? 'currentColor' : 'none'}
              style={{ animationDelay: `${0.3 + i * 0.03}s` }}
            />
          ))}
        </div>
      )}
      {topCustomerJobs !== null && <Note>{biggestFan(topCustomerJobs)}</Note>}
      {fiveStarReviews > 0 && (
        <p className="yr-rise mt-4 flex flex-wrap items-center gap-2 text-base font-medium sm:text-lg" style={{ animationDelay: '1.1s' }}>
          <span className="yr-accent flex" aria-hidden="true">
            {[0, 1, 2, 3, 4].map(i => <Star key={i} className="h-5 w-5" fill="currentColor" />)}
          </span>
          {plural(fiveStarReviews, 'five-star review')}
        </p>
      )}
    </>
  );
}

function Kept({ review, format }: SlideProps) {
  const { revenue, subscriptionTotal } = review.current;
  return (
    <>
      <Label>What you kept</Label>
      <Title>After subscriptions, you kept</Title>
      <Huge value={revenue - subscriptionTotal} format={format.money} />
      <div className="yr-receipt yr-rise mx-auto mt-2 w-full max-w-sm px-5 pt-4 text-sm" style={{ animationDelay: '0.4s' }}>
        <dl className="space-y-1.5 tabular-nums">
          <div className="flex justify-between gap-3 font-bold"><dt>Money earned</dt><dd>{format.money(revenue)}</dd></div>
          {receiptLines(review.current).map(sub => (
            <div key={sub.id} className="flex justify-between gap-3">
              <dt className="truncate">{sub.name}</dt>
              <dd className="shrink-0">-{format.money(sub.total)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-dashed border-slate-400 pt-1.5 font-bold">
            <dt>Kept</dt><dd>{format.money(revenue - subscriptionTotal)}</dd>
          </div>
        </dl>
      </div>
      <Note>Based on your Burn Rate due dates.</Note>
    </>
  );
}

function Builder({ review }: SlideProps) {
  return (
    <div className="text-center">
      <p className="yr-rise text-lg font-bold">If your {review.year} were a tool, it would be</p>
      <div className="yr-pop yr-accent mx-auto my-6 w-[min(56vw,30vh)]" style={{ animationDelay: '0.4s' }}>
        <BuilderTool tool={review.builderType.tool} />
      </div>
      <h2 className="yr-rise yr-title font-display font-bold" style={{ animationDelay: '0.7s' }}>{review.builderType.name}</h2>
      <Note>{review.builderType.reason}</Note>
    </div>
  );
}

function Finale({ review, format, onClose, onShare, onReplay }: SlideProps) {
  const { current } = review;
  const facts = [
    { value: whole(current.jobs), label: current.jobs === 1 ? 'job' : 'jobs' },
    { value: format.money(current.revenue), label: 'earned' },
    { value: whole(current.hours), label: 'hours given back' },
    { value: whole(current.customers), label: current.customers === 1 ? 'customer' : 'customers' },
  ];
  const button = 'flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-base font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-current';
  return (
    <>
      <Logo on="dark" className="yr-pop mx-auto mb-3 size-[clamp(4.5rem,26vh_-_90px,11rem)]" />
      <Title>That is {review.year}, boxed and built</Title>
      <dl className="my-4 grid grid-cols-2 gap-3">
        {facts.map((fact, i) => (
          <div key={fact.label} className="yr-soft yr-pop flex flex-col-reverse rounded-xl px-4 py-3" style={{ animationDelay: `${0.2 + i * 0.1}s` }}>
            <dt className="text-sm font-semibold">{fact.label}</dt>
            <dd className="yr-accent font-display text-3xl font-bold">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {/* Above the tap zones, so these are pressed rather than skipped past. */}
      <div className="relative z-20 space-y-2">
        <button type="button" className={`${button} yr-ink-bg`} onClick={onClose}>See the full recap</button>
        <button type="button" className={`${button} yr-soft`} onClick={onShare}>
          <Share2 className="h-5 w-5" aria-hidden="true" /> Get a video or picture
        </button>
        <button type="button" className={button} onClick={onReplay}>
          <RotateCcw className="h-5 w-5" aria-hidden="true" /> Play it again
        </button>
      </div>
    </>
  );
}

function QuoteSlide({ quote, first, tilt }: { quote: Quote; first: boolean; tilt: number }) {
  return (
    <>
      <Label>{first ? 'In their words' : 'And another'}</Label>
      <div className="mt-6">
        <QuoteNote quote={quote} sing tilt={tilt} />
      </div>
    </>
  );
}

function Badges({ review }: SlideProps) {
  return (
    <>
      <Label>Badges earned</Label>
      <Title>{review.badges.length === 1 ? 'You earned a badge' : `You earned ${review.badges.length} badges`}</Title>
      <BadgeGrid badges={review.badges} />
    </>
  );
}

const QUOTE_TONES = ['gold', 'brick', 'kraft'] as const;

/** Only the slides this year has something to say on. */
export function buildSlides(review: YearInReview): Slide[] {
  const { current } = review;
  const trip = planRoadTrip(current.cityVisits);
  const slides: Array<Slide | false> = [
    { id: 'cover', tone: 'navy', seconds: 5, render: Cover },
    { id: 'jobs', tone: 'teal', render: Jobs },
    current.revenue > 0 && { id: 'money', tone: 'gold', render: Money },
    review.sameMonths !== null && { id: 'same-months', tone: 'cream', seconds: 8, render: SameMonths },
    current.bestMonth !== null && { id: 'best-month', tone: 'navy', render: BestMonth },
    current.hourlyRate !== null && { id: 'hourly-rate', tone: 'brick', render: HourlyRate },
    current.hours > 0 && { id: 'hours', tone: 'kraft', render: Hours },
    current.services.length > 0 && {
      id: 'services',
      tone: 'teal',
      render: () => <RankedSlide label="Greatest hits" title={`${current.services[0].name} was on repeat`} items={current.services} />,
    },
    current.cities.length > 0 && {
      id: 'cities',
      tone: 'gold',
      // Long enough for the van to get home, plus a moment to look at the map.
      seconds: trip ? Math.max(8, Math.ceil(roadTripSeconds(trip)) + 2) : undefined,
      render: ({ paused }) => trip ? (
        <>
          <Label>On the road</Label>
          <Title>{current.cities[0].name} kept you busiest</Title>
          <RoadTripMap trip={trip} paused={paused} className="mt-4 min-h-0 max-h-[36rem] flex-1" />
        </>
      ) : <RankedSlide label="On the road" title={`${current.cities[0].name} kept you busiest`} items={current.cities} />,
    },
    current.sources.length > 0 && {
      id: 'sources',
      tone: 'cream',
      render: () => <RankedSlide label="How they found you" title={`${current.sources[0].name} sent the most work your way`} items={current.sources} />,
    },
    { id: 'customers', tone: 'navy', seconds: 8, render: Customers },
    ...current.quotes.slice(0, MAX_QUOTES).map((quote, i): Slide => ({
      id: `quote-${quote.id}`,
      tone: QUOTE_TONES[i],
      seconds: quoteSeconds(quote.short) + 1,
      render: () => <QuoteSlide quote={quote} first={i === 0} tilt={i % 2 ? 1.5 : -1.5} />,
    })),
    current.subscriptionTotal > 0 && { id: 'kept', tone: 'teal', seconds: 9, render: Kept },
    review.badges.length > 0 && { id: 'badges', tone: 'navy', seconds: 8, render: Badges },
    { id: 'builder', tone: 'brick', render: Builder },
    { id: 'finale', tone: 'navy', render: Finale },
  ];
  return slides.filter((slide): slide is Slide => slide !== false);
}
