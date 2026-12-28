import { useEffect, useState, type ComponentType } from 'react';
import { useLocation } from 'react-router-dom';
import { holidayModeFor, isHolidaySeason } from '../../utils/holidayTheme';
import type { HolidaySnowProps } from './HolidaySnow';

/**
 * Decides whether the Christmas snow belongs on this page today. The snow
 * itself is a separate download, so outside the season it costs visitors
 * nothing.
 */
export default function HolidayTheme() {
  const { pathname } = useLocation();
  const [Snow, setSnow] = useState<ComponentType<HolidaySnowProps> | null>(null);
  const mode = holidayModeFor(pathname);
  const wanted = mode !== 'hidden' && isHolidaySeason(new Date());

  // Not React.lazy: that throws when the download fails, and a missing
  // snowflake must never take the page down with it.
  useEffect(() => {
    if (!wanted || Snow) return;
    let cancelled = false;
    import('./HolidaySnow').then(
      (module) => { if (!cancelled) setSnow(() => module.default); },
      () => {},
    );
    return () => { cancelled = true; };
  }, [wanted, Snow]);

  if (!wanted || !Snow) return null;
  return <Snow pathname={pathname} quiet={mode === 'quiet'} />;
}
