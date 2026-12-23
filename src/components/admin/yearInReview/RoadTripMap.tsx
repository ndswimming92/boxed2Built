import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import type { RoadTrip } from '../../../utils/roadTrip';
import { drawRoadTrip, layoutRoadTrip } from '../../../utils/roadTripDrawing';
import { plural } from '../../../utils/yearInReviewText';
import { loadCanvasFonts, loadLogo } from '../../../utils/yearInReviewImage';

interface RoadTripMapProps {
  trip: RoadTrip;
  paused?: boolean;
  /** Adds a button to watch the drive again. */
  replayable?: boolean;
  className?: string;
}

/** The van driving the year's cities. Sets off once it is on screen; with less motion it shows the finished trip. */
export default function RoadTripMap({ trip, paused = false, replayable = false, className = '' }: RoadTripMapProps) {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const [run, setRun] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => { pausedRef.current = paused; }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let stopped = false;
    let frame = 0;
    let onScreen = false;
    let elapsed = 0;
    let cleanUp = () => {};

    Promise.all([loadLogo('light'), loadCanvasFonts()])
      .then(([logo]) => {
        if (stopped) return;
        let map = layoutRoadTrip(ctx, trip, 1, 1);
        const draw = () => drawRoadTrip(ctx, map, reducedMotion ? map.seconds + 1 : elapsed, logo);

        const resize = new ResizeObserver(() => {
          const { clientWidth, clientHeight } = canvas;
          if (!clientWidth || !clientHeight) return;
          const scale = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = clientWidth * scale;
          canvas.height = clientHeight * scale;
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          map = layoutRoadTrip(ctx, trip, clientWidth, clientHeight);
          draw();
        });
        resize.observe(canvas);

        let last = 0;
        const tick = (now: number) => {
          // A long gap means the tab was hidden. Carry on from there rather than jump.
          if (last && !pausedRef.current) elapsed += Math.min(0.1, (now - last) / 1000);
          last = now;
          draw();
          if (onScreen && elapsed < map.seconds + 1) frame = requestAnimationFrame(tick);
        };
        const watch = new IntersectionObserver(
          ([entry]) => {
            onScreen = entry.isIntersecting;
            cancelAnimationFrame(frame);
            last = 0;
            if (onScreen && !reducedMotion) frame = requestAnimationFrame(tick);
          },
          { threshold: 0.4 },
        );
        watch.observe(canvas);
        cleanUp = () => {
          resize.disconnect();
          watch.disconnect();
        };
      })
      .catch(err => {
        console.error('Error drawing the road trip:', err);
        if (!stopped) setFailed(true);
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      cleanUp();
    };
  }, [trip, reducedMotion, run]);

  const visits = trip.stops.flatMap(({ visit }) => (visit ? [`${visit.name}, ${plural(visit.jobs, 'job')}`] : []));
  const summary = `Map of a van driving from ${trip.home.name} to each city: ${visits.join('; ')}.`;

  if (failed) return <p className={className}>{visits.join('. ')}.</p>;
  return (
    <div className={`relative ${className}`}>
      <canvas ref={canvasRef} role="img" aria-label={summary} className="absolute inset-0 h-full w-full" />
      {replayable && !reducedMotion && (
        <button
          type="button"
          onClick={() => setRun(n => n + 1)}
          className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-brand-navy px-3 py-2 text-sm font-semibold text-white hover:bg-brand-navy-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-2"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Drive it again
        </button>
      )}
    </div>
  );
}
