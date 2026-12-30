import { useCallback, useEffect, useRef, useState } from 'react';
import { Snowflake } from 'lucide-react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { trackEvent } from '../../utils/analytics';
import {
  isHintSeen, readSnowmanParts, readSnowPreference, rememberHintSeen, saveSnowmanParts, saveSnowPreference,
  SNOWMAN_DONE, SNOWMAN_LINES, SNOWMAN_STEPS, type SnowPreference,
} from '../../utils/holidayTheme';
import SnowCanvas from './SnowCanvas';
import Snowman from './Snowman';

export interface HolidaySnowProps {
  pathname: string;
  /** A form or payment page: nothing falls unless the visitor asks for it here. */
  quiet: boolean;
}

const TEXT_FIELD = 'textarea, select, input:not([type=checkbox], [type=radio], [type=button], [type=submit])';
const HINT = 'Catch a falling snowflake to build me!';
const BUBBLE_MS = 7000;
/** The first hint waits for this much scrolling or this long, so it never covers the page's opening. */
const HINT_SCROLL_PX = 300;
const HINT_DELAY_MS = 4000;

/** Someone is typing, checking out, or has the homepage quote form in front of them. */
function isVisitorBusy(): boolean {
  if (document.activeElement?.matches(TEXT_FIELD)) return true;
  if (document.querySelector('[aria-modal="true"]')) return true;
  const form = document.getElementById('contact-form-section')?.getBoundingClientRect();
  return Boolean(form && form.top < window.innerHeight * 0.6 && form.bottom > window.innerHeight * 0.4);
}

/** The last stretch of the page, where the small footer links are and nothing may cover them. */
function isAtPageEnd(): boolean {
  const { scrollHeight } = document.documentElement;
  const scrollable = scrollHeight - window.innerHeight;
  return scrollable > 240 && scrollable - window.scrollY < 120;
}

/**
 * The Christmas snow: a light fall that piles up along the bottom of the
 * screen, a snowman built out of the flakes visitors catch, and the button
 * that switches it all off for them.
 */
export default function HolidaySnow({ pathname, quiet }: HolidaySnowProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [preference, setPreference] = useState<SnowPreference | null>(readSnowPreference);
  // The quiet page, if any, where the visitor switched the snow on themselves.
  const [askedOn, setAskedOn] = useState<string | null>(null);
  const [busy, setBusy] = useState(isVisitorBusy);
  const [atPageEnd, setAtPageEnd] = useState(isAtPageEnd);
  const [parts, setParts] = useState(readSnowmanParts);
  const [bubble, setBubble] = useState<string | null>(
    () => (readSnowmanParts() === 0 && !isHintSeen() ? HINT : null),
  );
  const [hintWaiting, setHintWaiting] = useState(true);
  const shownBubble = hintWaiting && bubble === HINT ? null : bubble;

  const partsRef = useRef(parts);
  const lineRef = useRef(0);
  const snowmanRef = useRef<HTMLButtonElement>(null);
  const gatherRef = useRef<(() => void) | null>(null);

  const wantsSnow = preference ? preference === 'on' : !reducedMotion;
  const active = wantsSnow && (!quiet || askedOn === pathname);
  const resting = active && (busy || atPageEnd);

  // Polled, because the form can come into view by scrolling, by a jump link
  // or by the page above it changing height.
  useEffect(() => {
    const check = () => {
      setBusy(isVisitorBusy());
      setAtPageEnd(isAtPageEnd());
    };
    check();
    const timer = window.setInterval(check, 300);
    return () => window.clearInterval(timer);
  }, [pathname]);

  useEffect(() => {
    if (!hintWaiting) return undefined;
    const release = () => setHintWaiting(false);
    const onScroll = () => {
      if (window.scrollY >= HINT_SCROLL_PX) release();
    };
    const timer = window.setTimeout(release, HINT_DELAY_MS);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [hintWaiting]);

  useEffect(() => {
    if (!shownBubble || !active || resting) return;
    const timer = window.setTimeout(() => {
      setBubble(null);
      rememberHintSeen();
    }, BUBBLE_MS);
    return () => window.clearTimeout(timer);
  }, [shownBubble, active, resting]);

  const changeParts = useCallback((next: number) => {
    partsRef.current = next;
    setParts(next);
    saveSnowmanParts(next);
  }, []);

  const addPart = useCallback(() => {
    if (partsRef.current >= SNOWMAN_DONE) return;
    setBubble(SNOWMAN_STEPS[partsRef.current]);
    changeParts(partsRef.current + 1);
    if (partsRef.current === SNOWMAN_DONE) {
      trackEvent('holiday_snowman_built', 'holiday_theme', { event_category: 'engagement' });
    }
  }, [changeParts]);

  const toggle = () => {
    const next = active ? 'off' : 'on';
    setPreference(next);
    saveSnowPreference(next);
    setAskedOn(active ? null : pathname);
    trackEvent('holiday_snow_toggle', 'holiday_theme', { event_category: 'engagement', event_label: next });
  };

  const pressSnowman = () => {
    if (parts < SNOWMAN_DONE) {
      gatherRef.current?.();
      return;
    }
    setBubble(SNOWMAN_LINES[lineRef.current % SNOWMAN_LINES.length]);
    lineRef.current += 1;
  };

  const startOver = () => {
    setHintWaiting(false);
    changeParts(0);
    setBubble(HINT);
    snowmanRef.current?.focus();
  };

  return (
    <div className="print:hidden">
      {active && (
        <div
          className={`transition-[opacity,visibility] duration-500 ${resting ? 'invisible opacity-0' : ''}`}
        >
          <Snowman
            ref={snowmanRef}
            parts={parts}
            bubble={shownBubble}
            onPress={pressSnowman}
            onStartOver={startOver}
          />
          <SnowCanvas paused={resting} targetRef={snowmanRef} gatherRef={gatherRef} onCatch={addPart} />
        </div>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-label={active ? 'Turn the snow off' : 'Turn the snow on'}
        className={`fixed bottom-4 left-3 sm:bottom-6 sm:left-6 z-45 flex h-11 w-11 items-center justify-center gap-1.5 rounded-full bg-brand-navy-deep/90 text-xs sm:w-auto sm:px-3 font-semibold text-white shadow-lg transition-[background-color,opacity,visibility] duration-300 hover:bg-brand-navy-deep ${
          atPageEnd ? 'invisible opacity-0' : ''
        }`}
      >
        <Snowflake size={18} className={active ? 'text-brand-gold' : 'text-white/70'} aria-hidden="true" />
        <span className="hidden sm:inline">{active ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}
