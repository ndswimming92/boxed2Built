import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';

interface SnowCanvasProps {
  /** Freeze everything where it is, for when the snow is faded out. */
  paused: boolean;
  /** The snowman, where caught flakes fly to. */
  targetRef: RefObject<HTMLElement>;
  /** Filled in with a function that catches one flake, for the snowman's own button. */
  gatherRef: MutableRefObject<(() => void) | null>;
  onCatch: () => void;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  /** Set once caught: where it was, and how far along its flight it is (0 to 1). */
  flight?: { x: number; y: number; t: number };
}

interface Scene {
  flakes: Flake[];
  sparkles: { x: number; y: number; age: number }[];
  /** How full the snow pile is, 0 to 1. */
  depth: number;
}

const SECONDS_TO_FULL_PILE = 75;
const FLIGHT_SECONDS = 0.55;
const SPARKLE_SECONDS = 0.5;
/** A finger-sized target around every flake, however small it is drawn. */
const CATCH_RADIUS = 30;
const CONTROLS = 'a, button, input, select, textarea, label, summary, video, iframe, [role="button"], [role="dialog"]';

const newFlake = (width: number, y: number): Flake => {
  const size = Math.random();
  return {
    x: Math.random() * width,
    y,
    r: 2 + size * 4.5,
    speed: 22 + size * 30 + Math.random() * 10,
    phase: Math.random() * Math.PI * 2,
  };
};

/** Height of the drift at x: fixed, gentle hills that rise together as snow lands. */
const drift = (x: number, height: number, depth: number) =>
  Math.min(44, height * 0.055) * depth * (0.62 + 0.23 * Math.sin(x / 170 + 1) + 0.15 * Math.sin(x / 67 + 2.2));

function drawFlake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  // White with a cool edge, so it reads on the white sections and the navy ones.
  if (r < 4) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }
  for (const [style, width] of [['rgba(122,162,208,0.6)', 3], ['#fff', 1.2]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let arm = 0; arm < 6; arm += 1) {
      ctx.rotate(Math.PI / 3);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, r * 1.5);
      ctx.moveTo(-r * 0.4, r * 1.3);
      ctx.lineTo(0, r * 0.85);
      ctx.lineTo(r * 0.4, r * 1.3);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Falling snow and the pile it makes. The canvas never takes a click: taps are
 * read from the page as they pass, and only the ones that land on a flake and
 * not on a link, button or field count as a catch.
 */
export default function SnowCanvas({ paused, targetRef, gatherRef, onCatch }: SnowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Scene>({ flakes: [], sparkles: [], depth: 0.2 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || paused) return;

    const scene = sceneRef.current;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = performance.now();

    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      // Light snow: about 20 flakes on a phone, 45 on a desktop.
      const count = Math.round(Math.min(45, 14 + width / 45));
      while (scene.flakes.length < count) scene.flakes.push(newFlake(width, Math.random() * height * 0.9));
      scene.flakes.length = count;
    };

    const catchFlake = (flake: Flake) => {
      scene.sparkles.push({ x: flake.x, y: flake.y, age: 0 });
      flake.flight = { x: flake.x, y: flake.y, t: 0 };
    };

    const nearestTo = (x: number, y: number) => {
      let best: Flake | null = null;
      let bestDistance = Infinity;
      for (const flake of scene.flakes) {
        const distance = Math.hypot(flake.x - x, flake.y - y);
        if (!flake.flight && distance < bestDistance) {
          best = flake;
          bestDistance = distance;
        }
      }
      return { flake: best, distance: bestDistance };
    };

    const target = () => {
      const box = targetRef.current?.getBoundingClientRect();
      return box ? { x: box.left + box.width / 2, y: box.top + box.height * 0.6 } : { x: 0, y: height };
    };

    const draw = (now: number) => {
      // Capped so coming back to a sleeping tab doesn't drop all the snow at once.
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      scene.depth = Math.min(1, scene.depth + dt / SECONDS_TO_FULL_PILE);

      ctx.clearRect(0, 0, width, height);

      const shade = ctx.createLinearGradient(0, height - 44, 0, height);
      shade.addColorStop(0, '#ffffff');
      shade.addColorStop(1, '#dce8f5');
      ctx.beginPath();
      ctx.moveTo(-2, height + 2);
      for (let x = -2; x <= width + 8; x += 8) ctx.lineTo(x, height - drift(x, height, scene.depth));
      ctx.lineTo(width + 8, height + 2);
      ctx.closePath();
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.strokeStyle = 'rgba(104,146,196,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const home = target();
      scene.flakes.forEach((flake, index) => {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = 'rgba(122,162,208,0.6)';
        ctx.lineWidth = 1;

        if (flake.flight) {
          const { flight } = flake;
          flight.t += dt / FLIGHT_SECONDS;
          const eased = flight.t * flight.t * (3 - 2 * flight.t);
          flake.x = flight.x + (home.x - flight.x) * eased;
          flake.y = flight.y + (home.y - flight.y) * eased - Math.sin(Math.PI * flight.t) * 60;
          if (flight.t >= 1) {
            scene.flakes[index] = newFlake(width, -10);
            onCatch();
            return;
          }
          // Rolls itself into a snowball on the way.
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.r + (9 - flake.r) * eased, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          return;
        }

        flake.phase += dt;
        flake.y += flake.speed * dt;
        flake.x += Math.sin(flake.phase) * 12 * dt;
        if (flake.y > height - drift(flake.x, height, scene.depth)) {
          scene.flakes[index] = newFlake(width, -10);
          return;
        }
        drawFlake(ctx, flake.x, flake.y, flake.r, flake.phase * 0.4);
      });

      scene.sparkles = scene.sparkles.filter((sparkle) => sparkle.age < SPARKLE_SECONDS);
      for (const sparkle of scene.sparkles) {
        sparkle.age += dt;
        const t = Math.min(1, sparkle.age / SPARKLE_SECONDS);
        ctx.fillStyle = `rgba(217,164,65,${1 - t})`;
        for (let i = 0; i < 8; i += 1) {
          const angle = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(sparkle.x + Math.cos(angle) * (6 + t * 22), sparkle.y + Math.sin(angle) * (6 + t * 22), 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      frame = requestAnimationFrame(draw);
    };

    const handleClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.(CONTROLS)) return;
      const { flake, distance } = nearestTo(event.clientX, event.clientY);
      if (flake && distance <= CATCH_RADIUS) catchFlake(flake);
    };

    resize();
    gatherRef.current = () => {
      const { x, y } = target();
      const { flake } = nearestTo(x, y);
      if (flake) catchFlake(flake);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener('click', handleClick);
    frame = requestAnimationFrame(draw);

    return () => {
      gatherRef.current = null;
      observer.disconnect();
      window.removeEventListener('click', handleClick);
      cancelAnimationFrame(frame);
    };
  }, [paused, targetRef, gatherRef, onCatch]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="holiday-snow"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full"
    />
  );
}
