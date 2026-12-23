import type { YearInReview } from './yearInReview';

/**
 * The picture for social media. Portrait 4:5, the tallest shape Instagram and
 * Facebook both show whole. It is public, so it never carries money or a
 * customer's name.
 */
export const SHARE_WIDTH = 1080;
export const SHARE_HEIGHT = 1350;

export interface ShareFact {
  value: string;
  label: string;
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** The numbers that are safe to post. A zero is left out rather than shown off. */
export function shareFacts({ current }: YearInReview): ShareFact[] {
  const hours = Math.round(current.hours);
  return [
    { count: current.jobs, label: plural(current.jobs, 'job done', 'jobs done') },
    { count: hours, label: `${plural(hours, 'hour', 'hours')} given back` },
    { count: current.cities.length, label: `${plural(current.cities.length, 'city', 'cities')} served` },
    { count: current.fiveStarReviews, label: plural(current.fiveStarReviews, 'five-star review', 'five-star reviews') },
  ]
    .filter(fact => fact.count > 0)
    .map(fact => ({ value: fact.count.toLocaleString('en-US'), label: fact.label }));
}

const NAVY = '#152747';
const GOLD = '#ecb045';
const CREAM = '#fff9ec';
const DISPLAY = 'Arvo, Rockwell, Georgia, serif';
const BODY = 'Inter, system-ui, sans-serif';

/**
 * The logo for a dark or light background. PNG, because Firefox will not draw an
 * SVG on a canvas without a set size.
 */
export async function loadLogo(on: 'dark' | 'light'): Promise<HTMLImageElement> {
  const logo = new Image();
  logo.src = on === 'dark' ? '/boxed2built_logo_white.png' : '/boxed2built_logo.png';
  await logo.decode();
  return logo;
}

/**
 * A canvas does not wait for web fonts by itself. Without them it still draws,
 * in the fallback faces, so a failure here is not worth stopping for.
 */
export async function loadCanvasFonts(): Promise<void> {
  await Promise.all(['700 100px Arvo', '500 40px Inter', '600 40px Inter', '700 40px Inter'].map(font => document.fonts.load(font))).catch(() => {});
}

/** Gold rays fading out from a point. `turn` spins them, in radians. */
export function drawRays(ctx: CanvasRenderingContext2D, x: number, y: number, reach = 760, turn = 0) {
  const glow = ctx.createRadialGradient(x, y, reach * 0.16, x, y, reach);
  glow.addColorStop(0, 'rgba(236, 176, 69, 0.34)');
  glow.addColorStop(1, 'rgba(236, 176, 69, 0)');
  ctx.fillStyle = glow;
  const rays = 20;
  for (let i = 0; i < rays; i += 1) {
    const angle = turn + (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, reach, angle, angle + Math.PI / rays);
    ctx.closePath();
    ctx.fill();
  }
}

/** The open box the logo rises out of. */
function drawBox(ctx: CanvasRenderingContext2D) {
  const left = 340;
  const right = 740;
  const top = 560;
  ctx.fillStyle = '#a97038';
  for (const [edge, side] of [[left, -1], [right, 1]]) {
    ctx.beginPath();
    ctx.moveTo(edge, top);
    ctx.lineTo(540, top);
    ctx.lineTo(540 + side * 55, top - 46);
    ctx.lineTo(edge + side * 80, top - 46);
    ctx.closePath();
    ctx.fill();
  }
  const cardboard = ctx.createLinearGradient(left, top, right, top + 100);
  cardboard.addColorStop(0, '#dba86c');
  cardboard.addColorStop(1, '#c2854a');
  ctx.fillStyle = cardboard;
  ctx.fillRect(left, top, right - left, 100);
  ctx.fillStyle = 'rgba(143, 92, 43, 0.55)';
  ctx.fillRect(left, top, right - left, 10);
  ctx.fillStyle = 'rgba(255, 249, 236, 0.8)';
  ctx.fillRect(508, top + 10, 64, 46);
}

/** Shrinks the type until the text fits the width. */
export function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, size: number, font: (size: number) => string) {
  const smallest = size * 0.6;
  let px = size;
  ctx.font = font(px);
  while (px > smallest && ctx.measureText(text).width > max) {
    px -= 1;
    ctx.font = font(px);
  }
  ctx.fillText(text, x, y);
}

export function drawShareImage(canvas: HTMLCanvasElement, review: YearInReview, logo: HTMLImageElement): void {
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw the picture');

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  drawRays(ctx, 540, 290);
  drawBox(ctx);
  // Solid navy inside the ring keeps the rays from running through the lettering.
  const logoHeight = 450 * (logo.naturalHeight / logo.naturalWidth);
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.arc(540, 50 + logoHeight / 2, 218, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(logo, 540 - 225, 50, 450, logoHeight);

  ctx.fillStyle = CREAM;
  ctx.font = `700 78px ${DISPLAY}`;
  ctx.fillText(`Our ${review.year}, unboxed`, 540, 748);

  const facts = shareFacts(review);
  const columns = facts.length === 1 ? 1 : 2;
  const gap = 28;
  const cardWidth = (920 - gap * (columns - 1)) / columns;
  facts.forEach((fact, i) => {
    // An odd one out at the end takes the whole row.
    const alone = columns === 2 && facts.length % 2 === 1 && i === facts.length - 1;
    const width = alone ? 920 : cardWidth;
    const x = 80 + (alone ? 0 : (i % columns) * (cardWidth + gap));
    const y = 796 + Math.floor(i / columns) * 202;
    ctx.fillStyle = i % 4 === 0 || i % 4 === 3 ? GOLD : CREAM;
    ctx.beginPath();
    ctx.roundRect(x, y, width, 180, 24);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.font = `700 92px ${DISPLAY}`;
    ctx.fillText(fact.value, x + width / 2, y + 100);
    ctx.font = `600 34px ${BODY}`;
    ctx.fillText(fact.label, x + width / 2, y + 150);
  });

  const cities = review.current.cities.slice(0, 4).map(city => city.name).join('  ·  ');
  ctx.fillStyle = CREAM;
  if (cities) fitText(ctx, cities, 540, 1244, 920, 34, size => `600 ${size}px ${BODY}`);
  ctx.fillStyle = GOLD;
  ctx.font = `600 34px ${BODY}`;
  ctx.fillText('Thank you for letting us build for you', 540, 1300);
}
