/* eslint-disable react-refresh/only-export-components -- the patches and how many fit across belong together */
import { CalendarCheck, Gift, HeartHandshake, Hourglass, MapPin, Package, Star, Sun, Trophy, type LucideIcon } from 'lucide-react';
import type { Badge, BadgeId } from '../../../utils/yearInReviewBadges';

const PATCHES: Record<BadgeId, { icon: LucideIcon; cloth: string; thread: string }> = {
  jobs: { icon: Package, cloth: '#ecb045', thread: '#152747' },
  cities: { icon: MapPin, cloth: '#1b8a84', thread: '#fff9ec' },
  weekend: { icon: Sun, cloth: '#c4492f', thread: '#fff9ec' },
  fives: { icon: Star, cloth: '#fdf3e0', thread: '#b5402a' },
  repeat: { icon: HeartHandshake, cloth: '#d9a066', thread: '#2b1a0b' },
  months: { icon: CalendarCheck, cloth: '#3d5a94', thread: '#ffd98a' },
  hours: { icon: Hourglass, cloth: '#1b8a84', thread: '#ffd98a' },
  best: { icon: Trophy, cloth: '#fdf3e0', thread: '#152747' },
  free: { icon: Gift, cloth: '#c4492f', thread: '#ffd98a' },
};

/** A circle with a scalloped edge, like an embroidered patch. */
const EDGE = (() => {
  const bumps = 22;
  const point = (i: number) => {
    const angle = (i / bumps) * Math.PI * 2;
    return `${(50 + 44 * Math.cos(angle)).toFixed(2)} ${(50 + 44 * Math.sin(angle)).toFixed(2)}`;
  };
  return `M${point(0)}${Array.from({ length: bumps }, (_, i) => `A6.4 6.4 0 0 1 ${point(i + 1)}`).join('')}Z`;
})();

/** Colors are set right on the shapes, because the video turns this into a picture. */
export function BadgePatch({ id, className }: { id: BadgeId; className?: string }) {
  const { icon: Icon, cloth, thread } = PATCHES[id];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d={EDGE} fill={cloth} />
      <circle cx="50" cy="50" r="40" fill="none" stroke={thread} strokeWidth="1.8" strokeDasharray="4.2 2.8" strokeLinecap="round" />
      <circle cx="50" cy="50" r="33" fill={thread} opacity="0.13" />
      <Icon x="28" y="28" width="44" height="44" color={thread} strokeWidth={1.7} />
    </svg>
  );
}

/** Two across while they are few, so each one is big. */
export const badgeColumns = (count: number) => (count > 6 ? 3 : Math.min(2, count));

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  const columns = badgeColumns(badges.length);
  const rows = Math.ceil(badges.length / columns);
  return (
    <ul className="mt-5 flex flex-wrap justify-center gap-y-[min(2vh,1.25rem)] text-center">
      {badges.map((badge, i) => (
        <li key={badge.id} className="yr-pop px-1" style={{ width: `${100 / columns}%`, animationDelay: `${0.3 + i * 0.18}s` }}>
          <BadgePatch id={badge.id} className={`mx-auto max-w-full ${rows > 2 ? 'w-[min(12vh,8rem)]' : 'w-[min(17vh,9rem)]'}`} />
          <p className="mt-1 text-sm font-bold leading-tight sm:text-base">{badge.name}</p>
          <p className="text-xs font-medium leading-tight sm:text-sm">{badge.detail}</p>
        </li>
      ))}
    </ul>
  );
}
