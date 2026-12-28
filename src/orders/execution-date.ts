const SUNDAY = 0;
const SATURDAY = 6;

export interface MarketHours {
  /** IANA name, e.g. America/New_York. */
  timeZone: string;
  /** Local time in the market, as HH:mm. */
  closeTime: string;
}

/**
 * Returns the day (YYYY-MM-DD) on which an order can be executed: today if it
 * is a weekday and the market has not closed yet, otherwise the next weekday.
 * "Today" and the time are the market's, not the server's.
 */
export function getExecutionDate(now: Date, market: MarketHours): string {
  const local = toMarketTime(now, market.timeZone);
  // From here on the date is only a calendar day, so plain UTC maths is safe.
  const day = new Date(`${local.day}T00:00:00Z`);

  // Both times are HH:mm, so comparing them as text is correct.
  if (local.time >= market.closeTime) {
    addDays(day, 1);
  }
  if (day.getUTCDay() === SATURDAY) {
    addDays(day, 2);
  } else if (day.getUTCDay() === SUNDAY) {
    addDays(day, 1);
  }
  return day.toISOString().slice(0, 10);
}

function addDays(day: Date, count: number): void {
  day.setUTCDate(day.getUTCDate() + count);
}

function toMarketTime(
  date: Date,
  timeZone: string,
): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  return {
    day: `${valueOf('year')}-${valueOf('month')}-${valueOf('day')}`,
    time: `${valueOf('hour')}:${valueOf('minute')}`,
  };
}
