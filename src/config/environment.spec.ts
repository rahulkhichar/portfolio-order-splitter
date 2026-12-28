import { validateEnvironment } from './environment.js';

const required = { PARTNERS: '[]' };

describe('validateEnvironment', () => {
  it('uses the defaults when nothing is set', () => {
    expect(validateEnvironment(required)).toMatchObject({
      PORT: 3000,
      QUANTITY_DECIMAL_PLACES: 3,
      DEFAULT_STOCK_PRICE: 100,
      MARKET_TIME_ZONE: 'America/New_York',
      MARKET_CLOSE_TIME: '16:00',
      SIGNATURE_MAX_AGE_SECONDS: 300,
      TRUSTED_PROXIES: 0,
      LOG_LEVEL: 'log',
      LOG_FORMAT: 'text',
    });
  });

  it('converts text values to numbers', () => {
    const environment = validateEnvironment({
      ...required,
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
    { MARKET_CLOSE_TIME: '4 PM' },
    { MARKET_CLOSE_TIME: '9:30' },
    { MARKET_CLOSE_TIME: '24:00' },
    { PARTNERS: '' },
    { PARTNERS: undefined },
    { SIGNATURE_MAX_AGE_SECONDS: '0' },
    { TRUSTED_PROXIES: '-1' },
    { LOG_LEVEL: 'loud' },
    { LOG_FORMAT: 'xml' },
  ])('rejects %o', (raw) => {
    expect(() => validateEnvironment({ ...required, ...raw })).toThrow(
      /Invalid configuration/,
    );
  });
});
