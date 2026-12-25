const SUNDAY = 0;
const SATURDAY = 6;

/**
 * Returns the day (YYYY-MM-DD) on which an order can be executed: today if the
 * market is open today (Monday to Friday), otherwise the next Monday.
 * "Today" is the calendar day in the market's time zone, not the server's.
 */
export function getExecutionDate(now: Date, marketTimeZone: string): string {
  // From here on the date is only a calendar day, so plain UTC maths is safe.
  const day = new Date(`${toCalendarDay(now, marketTimeZone)}T00:00:00Z`);

  if (day.getUTCDay() === SATURDAY) {
    day.setUTCDate(day.getUTCDate() + 2);
  } else if (day.getUTCDay() === SUNDAY) {
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return day.toISOString().slice(0, 10);
}

function toCalendarDay(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  return `${valueOf('year')}-${valueOf('month')}-${valueOf('day')}`;
}
