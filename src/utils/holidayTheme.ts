/**
 * Rules for the Christmas snow on the public site, kept apart from the drawing
 * so the component and the tests agree on when it runs, where it stays quiet
 * and what the snowman is made of.
 */

/** Dec 1 through Jan 6, every year, by the visitor's own clock. */
export function isHolidaySeason(now: Date): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6);
}

const matches = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** The admin, the customer portal, invoices and redirect links never get the theme. */
const HIDDEN = ['/admin', '/portal', '/pay', '/go', '/r'];

/**
 * Pages whose whole job is a form or a payment. The snow does not start by
 * itself here; the visitor can still switch it on.
 */
const QUIET = ['/contact', '/book', '/gift-cards', '/redeem-gift-card', '/lookup-request', '/unsubscribe-sales'];

export type HolidayMode = 'hidden' | 'quiet' | 'full';

export function holidayModeFor(pathname: string): HolidayMode {
  if (HIDDEN.some((base) => matches(pathname, base))) return 'hidden';
  if (QUIET.some((base) => matches(pathname, base))) return 'quiet';
  return 'full';
}

/** What the snowman says as each part goes on. One caught snowflake, one part. */
export const SNOWMAN_STEPS = [
  'Nice catch! Base is down, 5 to go.',
  'Stacking up nicely. 4 to go.',
  'Hello there! 3 to go.',
  'Love the hat. 2 to go.',
  'Toasty. 1 to go.',
  'Fully assembled, and no leftover parts!',
] as const;

export const SNOWMAN_DONE = SNOWMAN_STEPS.length;

/** What a finished snowman says when he is tapped, in turn. */
export const SNOWMAN_LINES = [
  'Happy holidays from Boxed2Built!',
  'Some assembly was required.',
  'I came without instructions.',
  'Stay warm out there!',
] as const;

export type SnowPreference = 'on' | 'off';

const PREFERENCE_KEY = 'b2b_holiday_snow';
const SNOWMAN_KEY = 'b2b_holiday_snowman';

/** The visitor's own choice, or null if they have never made one. */
export function readSnowPreference(): SnowPreference | null {
  try {
    const value = localStorage.getItem(PREFERENCE_KEY);
    return value === 'on' || value === 'off' ? value : null;
  } catch {
    return null;
  }
}

export function saveSnowPreference(value: SnowPreference): void {
  try {
    localStorage.setItem(PREFERENCE_KEY, value);
  } catch {
    // Storage blocked: the choice lasts until they leave.
  }
}

/** How many parts this visitor's snowman has, 0 to SNOWMAN_DONE. */
export function readSnowmanParts(): number {
  try {
    const parts = Number(localStorage.getItem(SNOWMAN_KEY));
    return Number.isInteger(parts) && parts >= 0 && parts <= SNOWMAN_DONE ? parts : 0;
  } catch {
    return 0;
  }
}

export function saveSnowmanParts(parts: number): void {
  try {
    localStorage.setItem(SNOWMAN_KEY, String(parts));
  } catch {
    // Storage blocked: he melts when they leave.
  }
}

const HINT_KEY = 'b2b_holiday_hint_seen';

/** Whether the "catch a snowflake" hint has already been shown this visit. */
export function isHintSeen(): boolean {
  try {
    return sessionStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberHintSeen(): void {
  try {
    sessionStorage.setItem(HINT_KEY, '1');
  } catch {
    // Storage blocked: the hint shows again on the next page.
  }
}
