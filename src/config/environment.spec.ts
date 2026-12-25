import { validateEnvironment } from './environment.js';

describe('validateEnvironment', () => {
  it('uses the defaults when nothing is set', () => {
    expect(validateEnvironment({})).toMatchObject({
      PORT: 3000,
      QUANTITY_DECIMAL_PLACES: 3,
      DEFAULT_STOCK_PRICE: 100,
      MARKET_TIME_ZONE: 'America/New_York',
    });
  });

  it('converts text values to numbers', () => {
    const environment = validateEnvironment({
      QUANTITY_DECIMAL_PLACES: '7',
      DEFAULT_STOCK_PRICE: '250.5',
    });

    expect(environment.QUANTITY_DECIMAL_PLACES).toBe(7);
    expect(environment.DEFAULT_STOCK_PRICE).toBe(250.5);
  });

  it.each([
    { QUANTITY_DECIMAL_PLACES: '-1' },
    { QUANTITY_DECIMAL_PLACES: '2.5' },
    { QUANTITY_DECIMAL_PLACES: 'three' },
    { DEFAULT_STOCK_PRICE: '0' },
    { MARKET_TIME_ZONE: 'Mars/Olympus' },
  ])('rejects %o', (raw) => {
    expect(() => validateEnvironment(raw)).toThrow(/Invalid configuration/);
  });
});
