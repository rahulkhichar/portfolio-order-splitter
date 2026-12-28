import { getExecutionDate } from './execution-date.js';

const NEW_YORK = { timeZone: 'America/New_York', closeTime: '16:00' };

const executionDate = (now: string, market = NEW_YORK) =>
  getExecutionDate(new Date(now), market);

describe('getExecutionDate', () => {
  // In January, New York is 5 hours behind UTC: 15:00Z is 10:00 there.
  it.each([
    ['Monday', '2026-01-05T15:00:00Z', '2026-01-05'],
    ['Friday', '2026-01-09T15:00:00Z', '2026-01-09'],
    ['Saturday', '2026-01-10T15:00:00Z', '2026-01-12'],
    ['Sunday', '2026-01-11T15:00:00Z', '2026-01-12'],
  ])('handles an order placed on %s', (_day, now, expected) => {
    expect(executionDate(now)).toBe(expected);
  });

  it.each([
    ['one minute before the close', '2026-01-05T20:59:59Z', '2026-01-05'],
    ['exactly at the close', '2026-01-05T21:00:00Z', '2026-01-06'],
    ['on Friday evening', '2026-01-10T01:00:00Z', '2026-01-12'],
    ['on Saturday evening', '2026-01-11T01:00:00Z', '2026-01-12'],
    ['on Sunday evening', '2026-01-12T01:00:00Z', '2026-01-12'],
    ['just after midnight on Monday', '2026-01-05T05:00:00Z', '2026-01-05'],
  ])('handles an order placed %s', (_when, now, expected) => {
    expect(executionDate(now)).toBe(expected);
  });

  it('follows daylight saving time', () => {
    // In July, New York is 4 hours behind UTC, so 20:00Z is the close.
    expect(executionDate('2026-07-06T19:59:00Z')).toBe('2026-07-06');
    expect(executionDate('2026-07-06T20:00:00Z')).toBe('2026-07-07');
  });

  it('uses the day of the market, not the UTC day', () => {
    // Friday 19:00 in UTC is already Saturday 00:30 in India.
    const now = '2026-01-09T19:00:00Z';
    const india = { timeZone: 'Asia/Kolkata', closeTime: '15:30' };

    expect(executionDate(now)).toBe('2026-01-09');
    expect(executionDate(now, india)).toBe('2026-01-12');
  });

  it('moves into the next month and year', () => {
    // Saturday 1 January 2028 and Saturday 30 December 2028.
    expect(executionDate('2028-01-01T15:00:00Z')).toBe('2028-01-03');
    expect(executionDate('2028-12-30T15:00:00Z')).toBe('2029-01-01');
  });
});
