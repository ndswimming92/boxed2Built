import { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

const DURATION_MS = 1200;

/** Runs a number up from zero. Screen readers only ever hear the final figure. */
export default function CountUp({ value, format }: { value: number; format: (value: number) => string }) {
  const reducedMotion = usePrefersReducedMotion();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = Math.min(1, Math.max(0, (now - start) / DURATION_MS));
      setProgress(1 - Math.pow(1 - elapsed, 3));
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden="true">{format(reducedMotion ? value : value * progress)}</span>
    </>
  );
}
