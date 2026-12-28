import { forwardRef } from 'react';
import { SNOWMAN_DONE } from '../../utils/holidayTheme';
import './Snowman.css';

interface SnowmanProps {
  /** How many parts are on: base, middle, head, hat, scarf, then nose, arms and tool belt. */
  parts: number;
  bubble: string | null;
  onPress: () => void;
  onStartOver: () => void;
}

/** How much of the drawing's height is filled, so the bubble sits just above him. */
const HEIGHT_BY_PARTS = ['22%', '40%', '65%', '86%', '102%', '102%', '102%'];

const SNOW = { fill: 'url(#snowman-snow)', stroke: '#8fb0d6', strokeWidth: 1.5 };

const Snowman = forwardRef<HTMLButtonElement, SnowmanProps>(({ parts, bubble, onPress, onStartOver }, ref) => {
  const done = parts >= SNOWMAN_DONE;

  return (
    <div className="pointer-events-none fixed bottom-1 left-[5.25rem] z-39 w-[4.5rem] sm:left-28 sm:w-28">
      <div
        className="absolute left-0 w-max max-w-[11rem] pb-2 sm:max-w-[14rem]"
        style={{ bottom: HEIGHT_BY_PARTS[parts] }}
      >
        <div
          className={
            bubble
              ? 'rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-brand-navy-deep shadow-lg sm:text-sm'
              : 'sr-only'
          }
        >
          <p role="status">{bubble}</p>
          {bubble && done && (
            <button type="button" onClick={onStartOver} className="pointer-events-auto mt-1 py-1 text-xs text-brand-navy underline hover:text-brand-navy-dark">
              Build a new one
            </button>
          )}
        </div>
      </div>

      <button
        ref={ref}
        type="button"
        onClick={onPress}
        aria-label={done ? 'Say hello to the snowman' : `Add a snowball to the snowman, ${parts} of ${SNOWMAN_DONE} parts built`}
        className="snowman-button block w-full rounded-lg"
      >
        <svg viewBox="0 0 120 160" className="block w-full overflow-visible" aria-hidden="true">
          <defs>
            <radialGradient id="snowman-snow" cx="0.38" cy="0.3" r="0.8">
              <stop offset="0.45" stopColor="#ffffff" />
              <stop offset="1" stopColor="#cfe0f2" />
            </radialGradient>
          </defs>

          {parts === 0 && (
            <g className="snowman-part">
              <path d="M8 158 C14 136 36 144 46 134 C58 122 74 128 82 138 C92 146 108 142 114 158 Z" {...SNOW} />
              <path d="M58 131 L84 118 L66 137 Z" fill="#ee8434" stroke="#c96618" strokeLinejoin="round" />
            </g>
          )}

          {parts >= 1 && <ellipse className="snowman-part" cx="60" cy="127" rx="36" ry="32" {...SNOW} />}

          {done && (
            <g className="snowman-part" fill="none" stroke="#7a5230" strokeWidth="3" strokeLinecap="round">
              <path d="M40 80 L14 94 M22 90 L16 84" />
              {/* A new key restarts the wave each time he says something. */}
              <path key={bubble} className="snowman-wave" d="M81 78 L105 58 M98 64 L99 54 M99 63 L109 65" />
            </g>
          )}

          {parts >= 2 && (
            <g className="snowman-part">
              <ellipse cx="60" cy="84" rx="25" ry="23" {...SNOW} />
              <circle cx="60" cy="82" r="2.2" fill="#152747" />
              <circle cx="60" cy="92" r="2.2" fill="#152747" />
            </g>
          )}

          {done && (
            <g className="snowman-part">
              <path d="M28 113 Q60 126 92 113 L94 122 Q60 136 26 122 Z" fill="#8a5a2b" stroke="#6b4320" />
              <rect x="50" y="117" width="20" height="15" rx="2" fill="#d9a441" stroke="#6b4708" />
              <text x="60" y="129" textAnchor="middle" fontSize="12" fontWeight="700" fill="#152747">B</text>
              <path d="M31 119 l12 3 v14 q-6 5 -12 -1 Z" fill="#a06c38" stroke="#6b4320" />
              <path d="M83 122 v18" stroke="#c98a4b" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="76" y="117" width="14" height="6" rx="1.5" fill="#64748b" stroke="#475569" />
            </g>
          )}

          {parts >= 3 && (
            <g className="snowman-part">
              <circle cx="60" cy="48" r="19" {...SNOW} />
              <circle cx="53" cy="44" r="2.4" fill="#152747" />
              <circle cx="67" cy="44" r="2.4" fill="#152747" />
              <path d="M52 55 Q60 61 68 55" fill="none" stroke="#152747" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          )}

          {parts >= 5 && (
            <g className="snowman-part" fill="#c8323c" stroke="#96222b">
              <path d="M70 68 L80 92 L70 95 L62 70 Z" />
              <path d="M41 62 Q60 74 79 62 L80 70 Q60 82 40 70 Z" />
            </g>
          )}

          {parts >= 4 && (
            <g className="snowman-part">
              <rect x="46" y="6" width="28" height="25" rx="2" fill="#152747" />
              <rect x="46" y="22" width="28" height="6" fill="#d9a441" />
              <rect x="37" y="29" width="46" height="5" rx="2.5" fill="#152747" />
            </g>
          )}

          {done && (
            <path className="snowman-part" d="M59 47 L83 51 L59 53 Z" fill="#ee8434" stroke="#c96618" strokeLinejoin="round" />
          )}
        </svg>
      </button>
    </div>
  );
});

Snowman.displayName = 'Snowman';

export default Snowman;
