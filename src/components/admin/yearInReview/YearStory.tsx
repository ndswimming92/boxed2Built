import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import ConfettiCanvas from '../../ConfettiCanvas';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import type { YearInReview } from '../../../utils/yearInReview';
import { Logo } from './graphics';
import { buildSlides, type SlideFormat } from './slides';
import './yearInReview.css';

const LIGHT_TONES = ['gold', 'kraft', 'cream'];

interface YearStoryProps {
  review: YearInReview;
  format: SlideFormat;
  /** Leaves the story for the recap underneath. */
  onClose: () => void;
  /** Leaves the story for the shareable picture. */
  onShare: () => void;
}

/**
 * The full-screen, tap-through half of Year in Review. Slides move on by
 * themselves and can be paused; for anyone who prefers less motion they wait
 * to be tapped.
 */
export default function YearStory({ review, format, onClose, onShare }: YearStoryProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [confettiDone, setConfettiDone] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Kept between renders, or pausing would hand the map a new trip and restart the drive.
  const slides = useMemo(() => buildSlides(review), [review]);
  const last = slides.length - 1;
  const slide = slides[index];

  const next = useCallback(() => setIndex(i => Math.min(i + 1, last)), [last]);
  const back = useCallback(() => setIndex(i => Math.max(i - 1, 0)), []);
  const finishConfetti = useCallback(() => setConfettiDone(true), []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') next();
      else if (event.key === 'ArrowLeft') back();
      else if (event.key === 'Tab') {
        const buttons = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)');
        if (!buttons?.length) return;
        const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
        const inside = dialogRef.current?.contains(document.activeElement);
        if (document.activeElement === edge || document.activeElement === dialogRef.current || !inside) {
          event.preventDefault();
          (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [back, next, onClose]);

  const iconButton =
    'flex h-10 w-10 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-current disabled:opacity-30';

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Your ${review.year}, unboxed`}
      tabIndex={-1}
      data-tone={slide.tone}
      data-paused={paused}
      className="yr-story fixed inset-0 z-9999 flex h-dvh flex-col overflow-hidden focus:outline-none"
    >
      <div className="relative z-20 mx-auto w-full max-w-xl px-4 pt-4">
        <div className="flex gap-1" aria-hidden="true">
          {slides.map((item, i) => (
            <span key={item.id} className="yr-soft h-1 flex-1 overflow-hidden rounded-full">
              <span
                className="yr-progress-fill"
                data-state={i < index || (i === index && (i === last || reducedMotion)) ? 'done' : i === index ? 'playing' : 'ahead'}
                style={{ '--yr-hold': `${slide.seconds ?? 7}s` } as CSSProperties}
                onAnimationEnd={next}
              />
            </span>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <div className="flex h-12 items-center gap-3">
            {/* The last slide shows the logo large, so it does not need it twice. */}
            {index < last && <Logo on={LIGHT_TONES.includes(slide.tone) ? 'light' : 'dark'} className="h-12 w-12" />}
            <p className="text-sm font-semibold">
              Slide {index + 1} of {slides.length}
            </p>
          </div>
          <div className="flex">
            {!reducedMotion && index < last && (
              <button type="button" className={iconButton} onClick={() => setPaused(p => !p)} aria-label={paused ? 'Resume' : 'Pause'}>
                {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
              </button>
            )}
            <button type="button" className={iconButton} onClick={onClose} aria-label="Close and see the recap">
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>
      </div>

      {/* Tap the left third to go back, anywhere else to go on. The labelled
          arrows below do the same for keyboards and screen readers. */}
      <div className="absolute inset-0 z-10 flex" aria-hidden="true">
        <div className="w-1/3" onClick={back} />
        <div className="flex-1" onClick={next} />
      </div>

      <div key={slide.id} aria-live="polite" className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col justify-center px-6 py-2">
        {slide.render({ review, format, onClose, onShare, onReplay: () => setIndex(0), paused })}
      </div>

      <div className="relative z-20 mx-auto flex w-full max-w-xl justify-between px-4 pb-4">
        <button type="button" className={iconButton} onClick={back} disabled={index === 0} aria-label="Previous slide">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button type="button" className={iconButton} onClick={next} disabled={index === last} aria-label="Next slide">
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {index === last && !confettiDone && !reducedMotion && <ConfettiCanvas onComplete={finishConfetti} />}
    </div>,
    document.body,
  );
}
