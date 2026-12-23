import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Home, Star } from 'lucide-react';
import { planRoadTrip } from '../../../utils/roadTrip';
import { drawRoadTrip, layoutRoadTrip, roadTripSeconds } from '../../../utils/roadTripDrawing';
import { jobsPerBox, percentChange, type Ranked, type YearInReview } from '../../../utils/yearInReview';
import { drawRays, loadCanvasFonts, loadLogo } from '../../../utils/yearInReviewImage';
import { biggestFan, plural, receiptLines, sameMonthsVerdict, upOrDown, whole } from '../../../utils/yearInReviewText';
import type { VideoRequest } from '../../../utils/yearInReviewVideo';
import type { Badge } from '../../../utils/yearInReviewBadges';
import { MAX_QUOTES, quoteSeconds, type Quote } from '../../../utils/yearInReviewQuotes';
import { BadgePatch, badgeColumns } from './badges';
import { BuilderTool } from './graphics';

/**
 * Two videos, drawn on a canvas and laid out in the 540 x 960 units a phone
 * would use. One is the owner's story again, each scene matching a slide in
 * slides.tsx. The other thanks the customers, for posting in public. Customers
 * are never named in either.
 */

export type VideoKind =
  | { audience: 'owner'; withMoney: boolean }
  /** `website` and `phone` are ready to read, and left out when empty. */
  | { audience: 'customers'; quotes: Quote[]; website: string; phone: string };

const W = 540;
const H = 960;
const LEFT = 36;
const WIDE = W - LEFT * 2;
const TOP = 104;
const BOTTOM = H - 36;
const DISPLAY = 'Arvo, Rockwell, Georgia, serif';
const BODY = 'Inter, system-ui, sans-serif';
const WIPE = 0.45;

interface Tone {
  bg: string;
  ink: string;
  accent: string;
  soft: string;
  light?: boolean;
}

/** The same colors as the tones in yearInReview.css. */
const TONES = {
  navy: { bg: '#152747', ink: '#fff9ec', accent: '#ecb045', soft: 'rgba(255, 249, 236, 0.16)' },
  teal: { bg: '#11625e', ink: '#fff9ec', accent: '#ecb045', soft: 'rgba(255, 249, 236, 0.16)' },
  brick: { bg: '#a93a25', ink: '#fff9ec', accent: '#f7c766', soft: 'rgba(255, 249, 236, 0.16)' },
  gold: { bg: '#ecb045', ink: '#152747', accent: '#172c6b', soft: 'rgba(21, 39, 71, 0.16)', light: true },
  kraft: { bg: '#d9a066', ink: '#2b1a0b', accent: '#152747', soft: 'rgba(43, 26, 11, 0.16)', light: true },
  cream: { bg: '#fdf3e0', ink: '#152747', accent: '#b5402a', soft: 'rgba(21, 39, 71, 0.12)', light: true },
} satisfies Record<string, Tone>;

/** One piece of a scene. Pieces stack from the top, and the stack is centered. */
interface Block {
  height: number;
  /** Space above it. */
  gap?: number;
  /** Draws with its own top at 0. */
  draw: (time: number) => void;
}

interface Scene {
  tone: Tone;
  seconds: number;
  blocks: Block[];
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (p: number) => 1 - Math.pow(1 - clamp01(p), 3);
const backOut = (p: number) => 1 + 2.7 * Math.pow(clamp01(p) - 1, 3) + 1.7 * Math.pow(clamp01(p) - 1, 2);

/** Turns one of the page's icons into something a canvas can draw. */
async function iconImage(icon: ReactElement, color: string): Promise<HTMLImageElement> {
  const holder = document.createElement('div');
  const root = createRoot(holder);
  flushSync(() => root.render(icon));
  const svg = holder.querySelector('svg')!;
  svg.setAttribute('width', '480');
  svg.setAttribute('height', '480');
  svg.setAttribute('color', color);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  root.unmount();
  await image.decode();
  return image;
}

export async function buildVideo(
  canvas: HTMLCanvasElement,
  review: YearInReview,
  kind: VideoKind,
): Promise<Pick<VideoRequest, 'seconds' | 'drawFrame'>> {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('This browser cannot draw the video.');
  const forCustomers = kind.audience === 'customers';
  const withMoney = kind.audience === 'owner' && kind.withMoney;
  const quotes = kind.audience === 'customers' ? kind.quotes : review.current.quotes.slice(0, MAX_QUOTES);
  const badges = forCustomers ? review.badges.filter(badge => badge.forCustomers) : review.badges;
  const [darkLogo, lightLogo, tool, homeNew, homeBack, star, patches] = await Promise.all([
    loadLogo('dark'),
    loadLogo('light'),
    iconImage(<BuilderTool tool={review.builderType.tool} />, TONES.brick.accent),
    iconImage(<Home />, TONES.navy.ink),
    iconImage(<Home fill="currentColor" />, TONES.navy.accent),
    iconImage(<Star fill="currentColor" />, '#e09a1f'),
    Promise.all(badges.map(badge => iconImage(<BadgePatch id={badge.id} />, TONES.navy.ink))),
    loadCanvasFonts(),
  ]);
  const { current, previous } = review;
  const dollars = (value: number) => `${value < 0 ? '-' : ''}$${whole(Math.abs(value))}`;

  // ── small tools ────────────────────────────────────────────────────────

  const text = (value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  };

  const measure = (value: string, font: string) => {
    ctx.font = font;
    return ctx.measureText(value).width;
  };

  const shorten = (value: string, font: string, max: number) => {
    if (measure(value, font) <= max) return value;
    let kept = value;
    while (kept && measure(`${kept}…`, font) > max) kept = kept.slice(0, -1);
    return `${kept.trimEnd()}…`;
  };

  const breakLines = (value: string, font: string, max: number) => {
    const lines: string[] = [];
    for (const word of value.split(' ')) {
      const last = lines[lines.length - 1];
      if (last !== undefined && measure(`${last} ${word}`, font) <= max) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  };

  /** Wraps to the fewest lines, then evens them out so no word is left on its own. */
  const wrap = (value: string, font: string, max = WIDE) => {
    let lines = breakLines(value, font, max);
    for (let width = max - 10; width > max * 0.4; width -= 10) {
      const tighter = breakLines(value, font, width);
      if (tighter.length > lines.length) break;
      lines = tighter;
    }
    return lines;
  };

  const panel = (x: number, y: number, width: number, height: number, radius: number | number[], color: string) => {
    if (width <= 0 || height <= 0) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };

  /** Fades and slides up into place. */
  const rise = (time: number, delay: number, draw: () => void) => {
    const p = easeOut((time - delay) / 0.6);
    if (p <= 0) return;
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(0, 24 * (1 - p));
    draw();
    ctx.restore();
  };

  /** Springs up from its own center. */
  const pop = (time: number, delay: number, x: number, y: number, draw: () => void) => {
    const share = clamp01((time - delay) / 0.6);
    if (share <= 0) return;
    const scale = 0.4 + 0.6 * backOut(share);
    ctx.save();
    ctx.globalAlpha *= clamp01(share * 2.5);
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
    draw();
    ctx.restore();
  };

  // ── pieces most scenes share ───────────────────────────────────────────

  const label = (value: string, tone: Tone): Block => {
    const font = `700 17px ${BODY}`;
    const width = measure(value, font) + 26;
    return {
      height: 34,
      draw: time => rise(time, 0, () => {
        ctx.save();
        ctx.rotate(-0.035);
        panel(0, 0, width, 34, 3, tone.ink);
        text(value, 13, 23, font, tone.bg);
        ctx.restore();
      }),
    };
  };

  const title = (value: string, tone: Tone, { delay = 0, centered = false, gap = 18 } = {}): Block => {
    const font = `700 40px ${DISPLAY}`;
    const lines = wrap(value, font);
    return {
      height: lines.length * 46,
      gap,
      draw: time => rise(time, delay, () =>
        lines.forEach((line, i) => text(line, centered ? W / 2 - LEFT : 0, 36 + i * 46, font, tone.ink, centered ? 'center' : 'left'))),
    };
  };

  const huge = (value: number, format: (value: number) => string, tone: Tone): Block => {
    let size = 136;
    while (size > 40 && measure(format(value), `700 ${size}px ${DISPLAY}`) > WIDE) size -= 4;
    return {
      height: size * 0.86,
      gap: 18,
      draw: time => text(format(value * easeOut(time / 1.2)), 0, size * 0.78, `700 ${size}px ${DISPLAY}`, tone.accent),
    };
  };

  const note = (value: string, tone: Tone, { delay = 0.9, centered = false } = {}): Block => {
    const font = `500 21px ${BODY}`;
    const lines = wrap(value, font);
    return {
      height: lines.length * 30,
      gap: 26,
      draw: time => rise(time, delay, () =>
        lines.forEach((line, i) => text(line, centered ? W / 2 - LEFT : 0, 22 + i * 30, font, tone.ink, centered ? 'center' : 'left'))),
    };
  };

  /** A name on the left, a figure on the right and a bar under both. */
  const barRow = (name: string, figure: string, share: number, delay: number, tone: Tone, bar: string, gap: number): Block => {
    const font = `700 18px ${BODY}`;
    return {
      height: 58,
      gap,
      draw: time => {
        text(name, 0, 18, font, tone.ink);
        text(figure, WIDE, 18, font, tone.ink, 'right');
        panel(0, 30, WIDE, 28, [0, 7, 7, 0], tone.soft);
        panel(0, 30, WIDE * share * easeOut((time - delay) / 1.1), 28, [0, 7, 7, 0], bar);
      },
    };
  };

  /** The logo in front of turning rays, 270 square. */
  const bigLogo = (time: number, tone: Tone) => {
    drawRays(ctx, WIDE / 2, 135, 400, time * 0.07);
    pop(time, 0, WIDE / 2, 135, () => {
      // Solid navy behind it, so the rays do not run through the lettering.
      ctx.fillStyle = tone.bg;
      ctx.beginPath();
      ctx.arc(WIDE / 2, 135, 131, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(darkLogo, WIDE / 2 - 135, 0, 270, 270 * (darkLogo.naturalHeight / darkLogo.naturalWidth));
    });
  };

  // ── the scenes ─────────────────────────────────────────────────────────

  const cover = (): Scene => {
    const tone = TONES.navy;
    const scale = WIDE / 320;
    return {
      tone,
      seconds: 4,
      blocks: [
        {
          height: 306 * scale,
          draw: time => {
            drawRays(ctx, WIDE / 2, 128 * scale, 420, time * 0.07);
            ctx.save();
            ctx.scale(scale, scale);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
            ctx.beginPath();
            ctx.ellipse(160, 294, 126, 9, 0, 0, Math.PI * 2);
            ctx.fill();
            const flap = backOut(time / 0.55);
            for (const [hinge, corner, outer, inner] of [[160, 50, 10, 130], [160, 270, 310, 190]]) {
              ctx.fillStyle = '#a97038';
              ctx.beginPath();
              ctx.moveTo(hinge, 130);
              ctx.lineTo(corner, 130);
              ctx.lineTo(outer, 130 - 28 * flap);
              ctx.lineTo(inner, 130 - 28 * flap);
              ctx.closePath();
              ctx.fill();
            }
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, -40, 320, 180);
            ctx.clip();
            ctx.font = `700 108px ${DISPLAY}`;
            ctx.textAlign = 'center';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 8;
            ctx.strokeStyle = tone.bg;
            const y = 120 + 120 * (1 - backOut((time - 0.45) / 1));
            ctx.strokeText(String(review.year), 160, y);
            ctx.fillStyle = tone.accent;
            ctx.fillText(String(review.year), 160, y);
            ctx.restore();
            const cardboard = ctx.createLinearGradient(50, 130, 270, 292);
            cardboard.addColorStop(0, '#dba86c');
            cardboard.addColorStop(1, '#c2854a');
            ctx.fillStyle = cardboard;
            ctx.beginPath();
            ctx.roundRect(50, 130, 220, 162, 4);
            ctx.fill();
            ctx.fillStyle = 'rgba(143, 92, 43, 0.55)';
            ctx.fillRect(50, 130, 220, 7);
            pop(time, 1.3, 160, 213, () => ctx.drawImage(lightLogo, 93, 146, 134, 134));
            ctx.restore();
          },
        },
        title(forCustomers ? `Thank you for ${review.year}` : `Your ${review.year}, unboxed`, tone, { delay: 0.8, centered: true, gap: 36 }),
        note(
          forCustomers
            ? 'To everyone who opened their door and handed us a box.'
            : review.inProgress ? 'Here is what you have built so far.' : 'Here is what you built.',
          tone,
          { delay: 1, centered: true },
        ),
      ],
    };
  };

  const jobs = (): Scene => {
    const tone = TONES.teal;
    // Customers have no use for how the year before went.
    const before = forCustomers ? null : previous;
    const perBox = jobsPerBox(Math.max(current.jobs, before?.jobs ?? 0));
    const columns = before
      ? [{ ...before, x: 0, width: 174 }, { ...current, x: 190, width: 278 }]
      : [{ ...current, x: 0, width: WIDE }];
    const piles = columns.map(column => {
      const boxes = Math.ceil(column.jobs / perBox);
      const across = Math.floor((column.width + 5) / 39);
      return { ...column, boxes, across, height: Math.ceil(boxes / across) * 34 };
    });
    const tallest = Math.max(...piles.map(pile => pile.height));
    const more = before ? current.jobs - before.jobs : 0;
    return {
      tone,
      seconds: 5,
      blocks: [
        label('Jobs done', tone),
        title(forCustomers ? 'You trusted us with' : 'You finished', tone),
        huge(current.jobs, whole, tone),
        title(current.jobs === 1 ? 'job' : 'jobs', tone, { gap: 12 }),
        {
          height: tallest + (before ? 32 : 0),
          gap: 28,
          draw: time => piles.forEach(pile => {
            for (let i = 0; i < pile.boxes; i += 1) {
              const inRow = Math.min(pile.across, pile.boxes - Math.floor(i / pile.across) * pile.across);
              const p = clamp01((time - 0.2 - Math.min(i * 0.05, 1.8)) / 0.5);
              if (p <= 0) continue;
              const x = pile.x + (pile.width - inRow * 39 + 5) / 2 + (i % pile.across) * 39;
              const y = tallest - (Math.floor(i / pile.across) + 1) * 34 - 60 * (1 - backOut(p));
              ctx.save();
              ctx.globalAlpha *= p * (pile.year === review.year ? 1 : 0.55);
              panel(x, y, 34, 29, 3, '#c98f54');
              panel(x, y, 34, 8, [3, 3, 0, 0], '#e2b27c');
              panel(x + 13.5, y, 7, 14, 0, 'rgba(255, 249, 236, 0.75)');
              ctx.restore();
            }
            if (before) text(`${pile.year}: ${whole(pile.jobs)}`, pile.x + pile.width / 2, tallest + 26, `700 18px ${BODY}`, tone.ink, 'center');
          }),
        },
        note(
          `${more > 0 ? `That is ${whole(more)} more than ${before!.year}. ` : ''}${perBox === 1 ? 'One box for every job.' : `Each box is ${perBox} jobs.`}`,
          tone,
        ),
      ],
    };
  };

  const money = (): Scene => {
    const tone = TONES.gold;
    const change = percentChange(current.revenue, previous?.revenue);
    const top = Math.max(current.revenue, previous?.revenue ?? 0);
    const years = previous ? [previous, current] : [current];
    return {
      tone,
      seconds: 5,
      blocks: [
        label('Money earned', tone),
        title('You brought in', tone),
        huge(current.revenue, dollars, tone),
        ...years.map((year, i) =>
          barRow(String(year.year), dollars(year.revenue), year.revenue / top, 0.3 + i * 0.3, tone, year === current ? tone.accent : tone.ink, i ? 18 : 30)),
        ...(change !== null && previous
          ? [note(
              `${upOrDown(change)} compared with ${previous.year}.${review.previousStarted ? ` Your first job was on ${review.previousStarted}, so ${previous.year} was a short year.` : ''}`,
              tone,
            )]
          : []),
      ],
    };
  };

  const sameMonths = (): Scene => {
    const tone = TONES.cream;
    const same = review.sameMonths!;
    const change = percentChange(same.current.revenue, same.previous.revenue) ?? 0;
    const top = Math.max(same.current.revenue, same.previous.revenue, 1);
    const tape = (year: number, row: { revenue: number; jobs: number }, delay: number): Block => ({
      height: 98,
      gap: 38,
      draw: time => {
        text(String(year), 0, 28, `700 28px ${DISPLAY}`, tone.ink);
        text(`${dollars(row.revenue)} from ${plural(row.jobs, 'job')}`, WIDE, 28, `700 19px ${BODY}`, tone.ink, 'right');
        const width = (WIDE - 54) * Math.max(0.04, row.revenue / top) * easeOut((time - delay) / 1.1);
        ctx.fillStyle = '#f7c948';
        ctx.fillRect(54, 66, width, 32);
        ctx.fillStyle = tone.ink;
        for (let x = 0; x < width; x += 13) ctx.fillRect(54 + x, 66, 1.6, 10);
        ctx.fillStyle = '#8a94a6';
        ctx.fillRect(54 + width, 66, 6, 32);
        panel(0, 44, 54, 54, [10, 10, 0, 10], '#2b3a55');
        ctx.fillStyle = '#f7c948';
        ctx.beginPath();
        ctx.arc(27, 71, 14, 0, Math.PI * 2);
        ctx.fill();
      },
    });
    return {
      tone,
      seconds: 5,
      blocks: [
        label('Fair and square', tone),
        title(`${sameMonthsVerdict(change)} over the same dates`, tone),
        { ...note(`${same.label}, both years`, tone, { delay: 0.2 }), gap: 14 },
        tape(review.year - 1, same.previous, 0.3),
        tape(review.year, same.current, 0.7),
        note(`${upOrDown(change)} in money earned over the same stretch.`, tone, { delay: 1.2 }),
      ],
    };
  };

  const bestMonth = (): Scene => {
    const tone = TONES.navy;
    const best = current.bestMonth!;
    const slot = (WIDE + 7) / 12;
    return {
      tone,
      seconds: 4.5,
      blocks: [
        label('Biggest month', tone),
        title(`${best.fullLabel} was your heavyweight`, tone),
        huge(best.revenue, dollars, tone),
        {
          height: 246,
          gap: 28,
          draw: time => current.months.forEach((month, i) => {
            const height = 214 * Math.max(0.02, month.revenue / best.revenue) * easeOut((time - 0.2 - i * 0.06) / 0.8);
            panel(i * slot, 214 - height, slot - 7, height, [6, 6, 0, 0], month === best ? tone.accent : tone.soft);
            text(month.label[0], i * slot + (slot - 7) / 2, 240, `700 16px ${BODY}`, tone.ink, 'center');
          }),
        },
        note(`${plural(best.jobs, 'job')} finished that month.`, tone),
      ],
    };
  };

  const hourlyRate = (): Scene => {
    const tone = TONES.brick;
    const change = percentChange(current.hourlyRate, previous?.hourlyRate);
    const size = 330;
    return {
      tone,
      seconds: 4.5,
      blocks: [
        label('Worth your time', tone),
        title('Every paid hour earned you', tone),
        {
          height: size,
          gap: 36,
          draw: time => {
            const p = easeOut(time / 1.4);
            ctx.save();
            ctx.translate(WIDE / 2, size / 2);
            ctx.save();
            ctx.globalAlpha *= clamp01(time * 3);
            ctx.rotate((-300 * (1 - p) * Math.PI) / 180);
            ctx.scale((0.5 + 0.5 * p) * (size / 100), (0.5 + 0.5 * p) * (size / 100));
            ctx.fillStyle = tone.accent;
            ctx.beginPath();
            for (const [x, y] of [[0, -48], [42, -24], [42, 24], [0, 48], [-42, 24], [-42, -24]]) ctx.lineTo(x, y);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = tone.bg;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 34, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            text(dollars(current.hourlyRate! * easeOut(time / 1.2)), 0, 26, `700 76px ${DISPLAY}`, tone.bg, 'center');
            ctx.restore();
          },
        },
        ...(change !== null && previous
          ? [note(`${upOrDown(change)} from ${dollars(previous.hourlyRate!)} in ${previous.year}.`, tone)]
          : []),
      ],
    };
  };

  const hours = (): Scene => {
    const tone = TONES.kraft;
    const movies = Math.floor(current.hours / 2);
    const extra = [
      movies > 1 ? `That is about ${whole(movies)} movie nights.` : '',
      current.hoursPerJob !== null && !forCustomers ? `Your average job took ${current.hoursPerJob.toFixed(1)} hours.` : '',
    ].filter(Boolean).join(' ');
    return {
      tone,
      seconds: 4.5,
      blocks: [
        label('Time given back', tone),
        title(forCustomers ? 'You got back' : 'Your customers got back', tone),
        huge(current.hours, whole, tone),
        title(`hours ${forCustomers ? 'you' : 'they'} did not spend hunting for screw F`, tone),
        ...(extra ? [note(extra, tone)] : []),
      ],
    };
  };

  const ranked = (heading: string, line: string, items: Ranked[], tone: Tone): Scene => {
    const top = items.slice(0, 5);
    return {
      tone,
      seconds: 4.5,
      blocks: [
        label(heading, tone),
        title(line, tone),
        ...top.map((item, i): Block => ({
          height: 58,
          gap: i ? 16 : 34,
          draw: time => rise(time, 0.3 + i * 0.15, () => {
            const figure = plural(item.jobs, 'job');
            const font = `700 21px ${BODY}`;
            text(String(i + 1), 0, 44, `700 44px ${DISPLAY}`, tone.accent);
            text(shorten(item.name, font, WIDE - 150), 52, 26, font, tone.ink);
            text(figure, WIDE, 26, `600 17px ${BODY}`, tone.ink, 'right');
            panel(52, 40, WIDE - 52, 10, 5, tone.soft);
            const width = (WIDE - 52) * (item.jobs / top[0].jobs) * easeOut((time - 0.4 - i * 0.15) / 1.1);
            panel(52, 40, width, 10, 5, tone.accent);
          }),
        })),
      ],
    };
  };

  const trip = planRoadTrip(current.cityVisits);
  const cities = (): Scene => {
    const tone = TONES.gold;
    const line = forCustomers
      ? current.cities.length > 1 ? `We came to see you in ${current.cities.length} cities` : `We came to see you in ${current.cities[0].name}`
      : `${current.cities[0].name} kept you busiest`;
    if (!trip) return ranked('On the road', line, current.cities, tone);
    const map = layoutRoadTrip(ctx, trip, WIDE, 600);
    return {
      tone,
      seconds: roadTripSeconds(trip) + 1.6,
      blocks: [
        label('On the road', tone),
        title(line, tone),
        { height: 600, gap: 26, draw: time => drawRoadTrip(ctx, map, time, lightLogo) },
      ],
    };
  };

  const customers = (): Scene => {
    const tone = TONES.navy;
    const { returningJobs, fiveStarReviews, topCustomerJobs } = current;
    const rows = Math.ceil(current.jobs / 10);
    return {
      tone,
      seconds: 5,
      blocks: [
        label('Your people', tone),
        title(
          `You helped ${plural(current.customers, 'customer')}${returningJobs > 0 ? `, and ${returningJobs} of your ${current.jobs} jobs were repeat business` : ''}`,
          tone,
        ),
        ...(current.jobs <= 60
          ? [{
              height: rows * 47 - 7,
              gap: 32,
              draw: (time: number) => {
                for (let i = 0; i < current.jobs; i += 1) {
                  const x = (i % 10) * 47;
                  const y = Math.floor(i / 10) * 47;
                  const back = i < returningJobs;
                  pop(time, 0.3 + i * 0.03, x + 20, y + 20, () => {
                    if (!back) ctx.globalAlpha *= 0.45;
                    ctx.drawImage(back ? homeBack : homeNew, x, y, 40, 40);
                  });
                }
              },
            }]
          : []),
        ...(topCustomerJobs !== null ? [note(biggestFan(topCustomerJobs), tone)] : []),
        ...(fiveStarReviews > 0
          ? [{
              height: 30,
              gap: 24,
              draw: (time: number) => rise(time, 1.1, () => {
                for (let i = 0; i < 5; i += 1) ctx.drawImage(star, i * 29, 2, 26, 26);
                text(plural(fiveStarReviews, 'five-star review'), 157, 22, `500 21px ${BODY}`, tone.ink);
              }),
            }]
          : []),
      ],
    };
  };

  const kept = (): Scene => {
    const tone = TONES.teal;
    const total = current.revenue - current.subscriptionTotal;
    const lines = [
      { name: 'Money earned', value: dollars(current.revenue), bold: true },
      ...receiptLines(current).map(sub => ({ name: sub.name, value: `-${dollars(sub.total)}`, bold: false })),
      { name: 'Kept', value: dollars(total), bold: true },
    ];
    const height = lines.length * 34 + 62;
    return {
      tone,
      seconds: 5,
      blocks: [
        label('What you kept', tone),
        title('After subscriptions, you kept', tone),
        huge(total, dollars, tone),
        {
          height,
          gap: 32,
          draw: time => rise(time, 0.4, () => {
            const width = 400;
            const left = (WIDE - width) / 2;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(left, 0);
            ctx.lineTo(left + width, 0);
            for (let i = 0; i <= 20; i += 1) ctx.lineTo(left + width - i * 20, height - (i % 2 ? 0 : 12));
            ctx.closePath();
            ctx.fill();
            lines.forEach((line, i) => {
              const font = `${line.bold ? 700 : 500} 18px ${BODY}`;
              const y = 38 + i * 34 + (i === lines.length - 1 ? 8 : 0);
              if (i === lines.length - 1) {
                ctx.strokeStyle = '#94a3b8';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.moveTo(left + 24, y - 27);
                ctx.lineTo(left + width - 24, y - 27);
                ctx.stroke();
                ctx.setLineDash([]);
              }
              text(shorten(line.name, font, 250), left + 24, y, font, '#152747');
              text(line.value, left + width - 24, y, font, '#152747', 'right');
            });
          }),
        },
      ],
    };
  };

  /** A note slapped onto the screen, its words lighting up one by one like lyrics. */
  const quoteScene = (quote: Quote, i: number, tone: Tone): Scene => {
    const pad = 32;
    let size = 38;
    let lines: string[] = [];
    // The biggest type that still leaves the note looking like a note.
    for (; size >= 24; size -= 1) {
      lines = wrap(`“${quote.short}”`, `700 ${size}px ${DISPLAY}`, WIDE - pad * 2);
      if (lines.length * size * 1.42 <= 460) break;
    }
    const font = `700 ${size}px ${DISPLAY}`;
    const step = size * 1.42;
    const seconds = quoteSeconds(quote.short) + 0.5;
    const pace = (seconds - 3) / quote.short.split(' ').length;
    const height = pad + 34 + 26 + lines.length * step + 58;
    return {
      tone,
      seconds,
      blocks: [
        label(i > 0 ? 'And another' : forCustomers ? 'In your words' : 'In their words', tone),
        {
          height,
          gap: 44,
          draw: time => {
            const landed = clamp01(time / 0.5);
            const scale = 1.35 - 0.35 * backOut(landed);
            ctx.globalAlpha *= clamp01(landed * 2.5);
            ctx.translate(WIDE / 2, height / 2);
            ctx.scale(scale, scale);
            ctx.rotate(((i % 2 ? 1.5 : -1.5) + 5 * (1 - easeOut(landed))) * (Math.PI / 180));
            ctx.translate(-WIDE / 2, -height / 2);

            const paper = ctx.createLinearGradient(0, 0, 0, height);
            paper.addColorStop(0, '#fffdf7');
            paper.addColorStop(1, '#fbf1dc');
            ctx.save();
            ctx.shadowColor = 'rgba(43, 26, 11, 0.4)';
            ctx.shadowBlur = 40;
            ctx.shadowOffsetY = 22;
            ctx.fillStyle = paper;
            ctx.fillRect(0, 0, WIDE, height);
            ctx.restore();
            ctx.save();
            ctx.translate(WIDE / 2, 0);
            ctx.rotate(0.035);
            ctx.fillStyle = 'rgba(222, 184, 122, 0.9)';
            ctx.fillRect(-66, -17, 132, 34);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
            ctx.fillRect(-66, -17, 132, 12);
            ctx.restore();

            for (let s = 0; s < 5; s += 1) {
              const x = pad + s * 39;
              pop(time, 0.3 + s * 0.1, x + 17, pad + 17, () => ctx.drawImage(star, x, pad, 34, 34));
            }
            let word = 0;
            lines.forEach((line, row) => {
              let x = pad;
              for (const piece of line.split(' ')) {
                ctx.save();
                ctx.globalAlpha *= 0.22 + 0.78 * clamp01((time - 0.7 - word * pace) / 0.35);
                text(piece, x, pad + 60 + row * step + size, font, '#152747');
                ctx.restore();
                x += measure(`${piece} `, font);
                word += 1;
              }
            });
            text(`A customer, ${quote.when}`, pad, height - 26, `600 19px ${BODY}`, '#5b4a36');
          },
        },
      ],
    };
  };

  const badgeScene = (earned: Badge[]): Scene => {
    const tone = TONES.navy;
    const columns = badgeColumns(earned.length);
    const cell = WIDE / columns;
    const patch = columns === 3 ? 108 : 150;
    const nameFont = `700 ${columns === 3 ? 17 : 21}px ${BODY}`;
    const detailFont = `500 ${columns === 3 ? 14 : 17}px ${BODY}`;
    const row = patch + (columns === 3 ? 82 : 76);
    const name = title(
      forCustomers ? 'You helped us earn these' : earned.length === 1 ? 'You earned a badge' : `You earned ${earned.length} badges`,
      tone,
    );
    return {
      tone,
      seconds: 4 + earned.length * 0.4,
      blocks: [
        label('Badges earned', tone),
        name,
        {
          height: Math.ceil(earned.length / columns) * row - 20,
          gap: 28,
          draw: time => earned.forEach((badge, i) => {
            const inRow = Math.min(columns, earned.length - Math.floor(i / columns) * columns);
            const x = (WIDE - inRow * cell) / 2 + (i % columns + 0.5) * cell;
            const y = Math.floor(i / columns) * row;
            pop(time, 0.4 + i * 0.22, x, y + patch / 2, () => {
              ctx.drawImage(patches[i], x - patch / 2, y, patch, patch);
              text(badge.name, x, y + patch + 22, nameFont, tone.ink, 'center');
              wrap(badge.detail, detailFont, cell - 10).forEach((line, l) =>
                text(line, x, y + patch + 44 + l * 17, detailFont, tone.ink, 'center'));
            });
          }),
        },
      ],
    };
  };

  /** The last thing a customer sees: thanks, then how to get in touch. */
  const invitation = (website: string, phone: string): Scene => {
    const tone = TONES.navy;
    return {
      tone,
      seconds: 6.5,
      blocks: [
        {
          height: 270,
          draw: time => bigLogo(time, tone),
        },
        title('Thank you for letting us build for you', tone, { delay: 0.2, centered: true, gap: 34 }),
        note(website || phone ? `Got a box waiting for ${review.year + 1}?` : `See you in ${review.year + 1}.`, tone, { delay: 0.6, centered: true }),
        ...(website
          ? [{
              height: 78,
              gap: 22,
              draw: (time: number) => pop(time, 0.9, WIDE / 2, 39, () => {
                panel(0, 0, WIDE, 78, 16, tone.accent);
                text(website, WIDE / 2, 51, `700 34px ${DISPLAY}`, tone.bg, 'center');
              }),
            }]
          : []),
        ...(phone ? [{ ...note(`Call or text ${phone}`, tone, { delay: 1.2, centered: true }), gap: 20 }] : []),
      ],
    };
  };

  const builder = (): Scene => {
    const tone = TONES.brick;
    return {
      tone,
      seconds: 5,
      blocks: [
        note(`If your ${review.year} were a tool, it would be`, tone, { delay: 0, centered: true }),
        { height: 290, gap: 34, draw: time => pop(time, 0.4, WIDE / 2, 145, () => ctx.drawImage(tool, WIDE / 2 - 145, 0, 290, 290)) },
        title(review.builderType.name, tone, { delay: 0.7, centered: true, gap: 30 }),
        note(review.builderType.reason, tone, { centered: true }),
      ],
    };
  };

  const finale = (): Scene => {
    const tone = TONES.navy;
    const facts = [
      { value: whole(current.jobs), label: current.jobs === 1 ? 'job' : 'jobs' },
      withMoney
        ? { value: dollars(current.revenue), label: 'earned' }
        : { value: whole(current.cities.length), label: current.cities.length === 1 ? 'city' : 'cities' },
      { value: whole(current.hours), label: 'hours given back' },
      { value: whole(current.customers), label: current.customers === 1 ? 'customer' : 'customers' },
    ];
    const card = (WIDE - 16) / 2;
    return {
      tone,
      seconds: 5.5,
      blocks: [
        {
          height: 270,
          draw: time => bigLogo(time, tone),
        },
        title(`That is ${review.year}, boxed and built`, tone, { delay: 0.2, centered: true, gap: 34 }),
        {
          height: 236,
          gap: 32,
          draw: time => facts.forEach((fact, i) => {
            const x = (i % 2) * (card + 16);
            const y = Math.floor(i / 2) * 126;
            pop(time, 0.4 + i * 0.12, x + card / 2, y + 55, () => {
              panel(x, y, card, 110, 16, '#2a3b5a');
              text(fact.value, x + 22, y + 56, `700 46px ${DISPLAY}`, tone.accent);
              text(fact.label, x + 22, y + 88, `600 18px ${BODY}`, tone.ink);
            });
          }),
        },
      ],
    };
  };

  const thanks = (website: string, phone: string): Scene[] => {
    const said = quotes.map((quote, i) => quoteScene(quote, i, [TONES.brick, TONES.teal, TONES.kraft][i % 3]));
    // Spread out, so the video keeps coming back to the customers.
    return [
      cover(),
      ...said.slice(0, 1),
      jobs(),
      ...(current.hours > 0 ? [hours()] : []),
      ...(current.cities.length > 0 ? [cities()] : []),
      ...said.slice(1, 2),
      ...(badges.length > 0 ? [badgeScene(badges)] : []),
      ...said.slice(2),
      invitation(website, phone),
    ];
  };

  // In the story's order. Without money, the scenes that are about money go too.
  const story = (): Scene[] => [
    cover(),
    jobs(),
    ...(withMoney && current.revenue > 0 ? [money()] : []),
    ...(withMoney && review.sameMonths ? [sameMonths()] : []),
    ...(withMoney && current.bestMonth ? [bestMonth()] : []),
    ...(withMoney && current.hourlyRate !== null ? [hourlyRate()] : []),
    ...(current.hours > 0 ? [hours()] : []),
    ...(current.services.length > 0 ? [ranked('Greatest hits', `${current.services[0].name} was on repeat`, current.services, TONES.teal)] : []),
    ...(current.cities.length > 0 ? [cities()] : []),
    ...(current.sources.length > 0 ? [ranked('How they found you', `${current.sources[0].name} sent the most work your way`, current.sources, TONES.cream)] : []),
    customers(),
    ...quotes.map((quote, i) => quoteScene(quote, i, [TONES.gold, TONES.brick, TONES.kraft][i % 3])),
    ...(withMoney && current.subscriptionTotal > 0 ? [kept()] : []),
    ...(badges.length > 0 ? [badgeScene(badges)] : []),
    builder(),
    finale(),
  ];

  const scenes = kind.audience === 'customers' ? thanks(kind.website, kind.phone) : story();

  const drawConfetti = (time: number) => {
    const colors = ['#ecb045', '#fff9ec', '#a93a25', '#2f9e97', '#d9a066'];
    for (let i = 0; i < 90; i += 1) {
      const age = time - 0.3 - ((i * 0.618) % 1) * 1.4;
      if (age < 0) continue;
      const y = -20 + age * (190 + ((i * 0.37) % 1) * 170);
      if (y > H + 20) continue;
      ctx.save();
      ctx.translate(((i * 0.7549) % 1) * W + Math.sin(age * 3 + i) * 16, y);
      ctx.rotate(age * 4 + i);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-5, -3 * Math.abs(Math.cos(age * 5 + i)) - 1, 10, 7 * Math.abs(Math.cos(age * 5 + i)) + 1);
      ctx.restore();
    }
  };

  const drawScene = (index: number, time: number) => {
    const { tone, blocks, seconds } = scenes[index];
    ctx.fillStyle = tone.bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.7);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // A stack too tall for the screen shrinks to fit rather than run off it.
    const total = blocks.reduce((sum, block, i) => sum + block.height + (i ? block.gap ?? 0 : 0), 0);
    const scale = Math.min(1, (BOTTOM - TOP) / total);
    ctx.save();
    ctx.translate(W / 2, TOP + (BOTTOM - TOP - total * scale) / 2);
    ctx.scale(scale, scale);
    ctx.translate(LEFT - W / 2, 0);
    blocks.forEach((block, i) => {
      if (i) ctx.translate(0, block.gap ?? 0);
      ctx.save();
      block.draw(time);
      ctx.restore();
      ctx.translate(0, block.height);
    });
    ctx.restore();

    const slot = (W - 32 + 5) / scenes.length;
    scenes.forEach((_, i) => {
      panel(16 + i * slot, 18, slot - 5, 5, 2.5, tone.soft);
      panel(16 + i * slot, 18, (slot - 5) * (i < index ? 1 : i === index ? clamp01(time / seconds) : 0), 5, 2.5, tone.ink);
    });
    if (index === scenes.length - 1) {
      drawConfetti(time);
      return;
    }
    if (!tone.light) {
      ctx.fillStyle = TONES.navy.bg;
      ctx.beginPath();
      ctx.arc(48, 66, 27, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(tone.light ? lightLogo : darkLogo, 20, 38, 56, 56);
  };

  const starts = scenes.map((_, i) => scenes.slice(0, i).reduce((sum, scene) => sum + scene.seconds, 0));

  return {
    seconds: scenes.reduce((sum, scene) => sum + scene.seconds, 0),
    drawFrame: (_ctx, time) => {
      const index = starts.filter(start => start <= time + 1e-6).length - 1;
      const since = time - starts[index];
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.imageSmoothingQuality = 'high';
      if (time === 0) {
        // The first frame is the thumbnail in a text message, so it shows the finished cover.
        drawScene(0, scenes[0].seconds);
        return;
      }
      if (index > 0 && since < WIPE) {
        // The next scene slides up over the one before.
        drawScene(index - 1, scenes[index - 1].seconds);
        const edge = H * (1 - easeOut(since / WIPE));
        ctx.save();
        ctx.translate(0, edge);
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.clip();
        drawScene(index, since);
        ctx.restore();
      } else {
        drawScene(index, since);
      }
    },
  };
}
