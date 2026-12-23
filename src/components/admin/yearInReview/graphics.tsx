import { Drill, Package } from 'lucide-react';
import type { BuilderType } from '../../../utils/yearInReview';

/** The real logo: white and gold for dark backgrounds, black and gold for light ones. */
export function Logo({ on, className = '' }: { on: 'dark' | 'light'; className?: string }) {
  return (
    <img
      src={on === 'dark' ? '/boxed2built_logo_white.svg' : '/boxed2built_logo.svg'}
      alt="Boxed2Built"
      width={200}
      height={200}
      // Its grey lettering needs navy behind it to stay readable on teal and red.
      className={`rounded-full ${on === 'dark' ? 'bg-brand-navy-deep' : ''} ${className}`}
    />
  );
}

/** An open box, printed with the logo, with the year coming out of it. */
export function UnboxedYear({ year, className = '' }: { year: number; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <span className="yr-rays" aria-hidden="true" />
      <svg viewBox="0 0 320 306" className="relative w-full" role="img" aria-label={`Boxed2Built box opening to show ${year}`}>
        <defs>
          {/* Everything above the box's front edge, so the year rises from inside it. */}
          <clipPath id="yr-above-box">
            <rect x="0" y="0" width="320" height="140" />
          </clipPath>
          <linearGradient id="yr-cardboard" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#dba86c" />
            <stop offset="1" stopColor="#c2854a" />
          </linearGradient>
        </defs>
        <ellipse cx="160" cy="294" rx="126" ry="9" fill="#000" opacity="0.22" />
        <g className="yr-unbox-flap yr-unbox-flap--left">
          <polygon points="50,130 160,130 130,102 10,102" fill="#a97038" />
        </g>
        <g className="yr-unbox-flap yr-unbox-flap--right">
          <polygon points="160,130 270,130 310,102 190,102" fill="#a97038" />
        </g>
        <g clipPath="url(#yr-above-box)">
          <text
            x="160"
            y="120"
            textAnchor="middle"
            className="yr-unbox-year font-display"
            fontWeight="700"
            fontSize="108"
            fill="#ecb045"
            stroke="#152747"
            strokeWidth="8"
            paintOrder="stroke"
          >
            {year}
          </text>
        </g>
        <rect x="50" y="130" width="220" height="162" rx="4" fill="url(#yr-cardboard)" />
        <rect x="50" y="130" width="220" height="7" fill="#8f5c2b" opacity="0.55" />
        <image href="/boxed2built_logo.svg" x="93" y="146" width="134" height="134" className="yr-stamp" />
      </svg>
    </div>
  );
}

/** One box per job, stacked from the floor up. */
export function BoxPile({ count, perBox, faded = false }: { count: number; perBox: number; faded?: boolean }) {
  const boxes = Math.ceil(count / perBox);
  return (
    <div className="flex w-full flex-wrap-reverse content-start justify-center gap-1" aria-hidden="true">
      {Array.from({ length: boxes }, (_, i) => (
        <span
          key={i}
          className={`yr-box yr-drop block h-6 w-7 sm:h-8 sm:w-9 ${faded ? 'yr-box--faded' : ''}`}
          style={{ animationDelay: `${0.2 + Math.min(i * 0.05, 1.8)}s` }}
        />
      ))}
    </div>
  );
}

/** A tape measure pulled out as far as `share` (0 to 1) of the row. */
export function TapeMeasure({ share, delay = 0 }: { share: number; delay?: number }) {
  return (
    <div className="flex items-end" aria-hidden="true">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg rounded-br-none bg-[#2b3a55]">
        <span className="h-6 w-6 rounded-full bg-[#f7c948]" />
      </span>
      <span className="block h-7 flex-1">
        <span
          className="yr-tape yr-grow-x block h-full"
          style={{ width: `${Math.max(4, Math.min(1, share) * 100)}%`, animationDelay: `${delay}s` }}
        />
      </span>
    </div>
  );
}

/** The tool the year earned, drawn big. */
export function BuilderTool({ tool }: { tool: BuilderType['tool'] }) {
  const size = 'h-full w-full';
  if (tool === 'drill') return <Drill className={size} strokeWidth={1.4} aria-hidden="true" />;
  if (tool === 'box') return <Package className={size} strokeWidth={1.4} aria-hidden="true" />;
  return (
    <svg viewBox="0 0 24 24" className={size} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {tool === 'key' && <path d="M5 3v13a4 4 0 0 0 4 4h11v-3H9.5A1.5 1.5 0 0 1 8 15.5V3Z" />}
      {tool === 'tape' && (
        <>
          <path d="M3 18V9a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v9Z" />
          <circle cx="9" cy="10.5" r="2.5" />
          <path d="M15 15h7v4M18 15v1.5" />
        </>
      )}
      {tool === 'level' && (
        <>
          <rect x="1.5" y="8" width="21" height="8" rx="1" />
          <rect x="8.5" y="10" width="7" height="4" rx="2" />
          <circle cx="12" cy="12" r="0.9" fill="currentColor" />
        </>
      )}
    </svg>
  );
}
