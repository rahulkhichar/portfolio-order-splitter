import { getExecutionDate } from './execution-date.js';

const NEW_YORK = 'America/New_York';

describe('getExecutionDate', () => {
  it.each([
    ['Monday', '2026-01-05T15:00:00Z', '2026-01-05'],
    ['Friday', '2026-01-09T15:00:00Z', '2026-01-09'],
    ['Saturday', '2026-01-10T15:00:00Z', '2026-01-12'],
    ['Sunday', '2026-01-11T15:00:00Z', '2026-01-12'],
  ])('handles an order placed on %s', (_day, now, expected) => {
    expect(getExecutionDate(new Date(now), NEW_YORK)).toBe(expected);
  });

  it('uses the market day, not the UTC day', () => {
    // Saturday 02:00 in UTC is still Friday evening in New York.
    const now = new Date('2026-01-10T02:00:00Z');

    expect(getExecutionDate(now, NEW_YORK)).toBe('2026-01-09');
    expect(getExecutionDate(now, 'UTC')).toBe('2026-01-12');
  });

  it('moves into the next month and year', () => {
    // Saturday 1 January 2028 and Saturday 30 December 2028.
    expect(getExecutionDate(new Date('2028-01-01T15:00:00Z'), NEW_YORK)).toBe(
      '2028-01-03',
    );
    expect(getExecutionDate(new Date('2028-12-30T15:00:00Z'), NEW_YORK)).toBe(
      '2029-01-01',
    );
  });
});
