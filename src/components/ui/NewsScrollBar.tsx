import React, { useEffect, useState } from 'react';

const FALLBACK_HEADER_OFFSET = 96;
/** Room kept free under the header, and above the text-us and back-to-top buttons. */
const TOP_CLEARANCE = 24;
const BOTTOM_CLEARANCE = 152;
const MAX_HEIGHT = 380;
const MIN_HEIGHT = 160;
/** Width of the marker (`w-8`), which is the widest part of the rail. */
const RAIL_WIDTH = 32;
/** Space between the cards and the rail: at most this, and never less than the minimum. */
const MAX_GAP = 28;
const MIN_GAP = 8;

interface NewsScrollBarProps {
  /** Element wrapping the story cards. */
  listRef: React.RefObject<HTMLElement>;
  /** Stories in the feed overall (loaded or not), when known. */
  total: number | null;
  /** Stories loaded on the page so far. */
  loaded: number;
}

/**
 * A slim rail in the empty margin to the right of the story cards. A numbered marker
 * travels down it to show which story the visitor has reached, out of how many there are.
 *
 * The rail is placed from the measured edge of the cards, not a fixed offset, so it cannot
 * cover them. When the margin is too narrow to hold it, it is not shown; the header's own
 * progress line still is.
 */
const NewsScrollBar: React.FC<NewsScrollBarProps> = ({ listRef, total, loaded }) => {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0, height: 0 });

  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      const list = listRef.current;
      if (!list) {
        setVisible(false);
        return;
      }

      const rect = list.getBoundingClientRect();
      const viewport = window.innerHeight;
      // Header publishes its live bottom edge (including any notification bar) on :root.
      const published = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--app-header-bottom'),
      );
      const headerBottom = Number.isFinite(published) ? published : FALLBACK_HEADER_OFFSET;

      // Centered in the free area beside the cards, and still while the page scrolls.
      const areaTop = headerBottom + TOP_CLEARANCE;
      const areaHeight = viewport - BOTTOM_CLEARANCE - areaTop;
      const height = Math.min(MAX_HEIGHT, areaHeight);
      const top = areaTop + (areaHeight - height) / 2;

      // clientWidth leaves out the browser's own scrollbar.
      const margin = document.documentElement.clientWidth - rect.right;
      const gap = Math.min(MAX_GAP, (margin - RAIL_WIDTH) / 2);

      const middle = top + height / 2;
      const fits = gap >= MIN_GAP && height >= MIN_HEIGHT;
      const needed = rect.height > viewport - headerBottom;
      const besideCards = rect.top < middle && rect.bottom > middle;
      const show = fits && needed && besideCards;
      setVisible(show);
      // Keep the last good position while hidden, so the fade out does not jump.
      if (show) setBox({ top, left: rect.right + gap, height });

      const scrollable = rect.height - viewport * 0.6;
      const scrolled = viewport * 0.4 - rect.top;
      setProgress(scrollable > 0 ? Math.min(1, Math.max(0, scrolled / scrollable)) : 1);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // Cards also move without a scroll, such as when a summary is expanded.
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [listRef, loaded]);

  if (loaded === 0) return null;

  // Measured against the whole feed, so the marker only reaches the end on the last story
  // and does not jump back when "Load more" adds to the list.
  const count = Math.max(total ?? loaded, loaded);
  const current = 1 + Math.round(progress * (loaded - 1));
  const percent = count > 1 ? ((progress * (loaded - 1)) / (count - 1)) * 100 : 100;

  return (
    <div
      aria-hidden={!visible}
      className={`hidden md:flex fixed z-30 w-8 flex-col items-center gap-3 pointer-events-none transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      style={box}
      role="progressbar"
      aria-label="Scroll progress through news"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-valuetext={`Story ${current} of ${count}`}
    >
      {/* The marker is centered on its point, so the track is inset by half its height. */}
      <div className="relative w-full flex-1 py-4">
        <div className="relative mx-auto h-full w-1 rounded-full bg-gray-200">
          <div
            className="absolute inset-x-0 top-0 rounded-full bg-linear-to-b from-brand-gold to-brand-navy"
            style={{ height: `${percent}%` }}
          />
          <span
            className="absolute left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand-navy text-xs font-semibold tabular-nums text-white shadow-md ring-2 ring-white"
            style={{ top: `${percent}%` }}
          >
            {current}
          </span>
        </div>
      </div>
      <span className="whitespace-nowrap text-xs font-medium tabular-nums text-gray-500">
        of {count}
      </span>
    </div>
  );
};

export default NewsScrollBar;
