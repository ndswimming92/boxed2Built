interface DayHours {
  day_of_week: string;
  opens: string | null;
  closes: string | null;
  is_closed: boolean;
}

const SHORT_DAYS: Record<string, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
};

const WEEK = Object.keys(SHORT_DAYS);

const isNextDay = (day: string, next: string) =>
  WEEK.includes(day) && WEEK.indexOf(next) === WEEK.indexOf(day) + 1;

const shortDay = (day: string) => SHORT_DAYS[day] ?? day;

function formatTime(time: string | null): string {
  if (!time) return '';
  const [hour, minute] = time.split(':');
  const hourNum = parseInt(hour, 10);
  return `${hourNum % 12 || 12}:${minute} ${hourNum >= 12 ? 'PM' : 'AM'}`;
}

/**
 * Folds neighbouring days that keep the same hours into one line, so a normal
 * week reads as "Mon – Fri", "Sat", "Sun" rather than seven rows. Expects the
 * days in the order they should be shown.
 */
export function groupBusinessHours(hours: DayHours[]): { days: string; time: string }[] {
  const groups: { first: string; last: string; time: string }[] = [];

  for (const day of hours) {
    const time = day.is_closed ? 'Closed' : `${formatTime(day.opens)} – ${formatTime(day.closes)}`;
    const previous = groups[groups.length - 1];
    if (previous?.time === time && isNextDay(previous.last, day.day_of_week)) {
      previous.last = day.day_of_week;
    } else {
      groups.push({ first: day.day_of_week, last: day.day_of_week, time });
    }
  }

  return groups.map(({ first, last, time }) => ({
    days: first === last ? shortDay(first) : `${shortDay(first)} – ${shortDay(last)}`,
    time,
  }));
}
