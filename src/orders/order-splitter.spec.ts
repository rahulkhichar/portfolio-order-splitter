import {
  InvalidOrderError,
  PortfolioStock,
  splitOrder,
} from './order-splitter.js';

const options = { defaultPrice: 100, quantityDecimalPlaces: 3 };

function split(
  stocks: PortfolioStock[],
  amount: number,
  overrides: Partial<typeof options> = {},
) {
  return splitOrder(stocks, amount, { ...options, ...overrides }).map(
    (line) => ({
      symbol: line.symbol,
      amount: line.amount.toNumber(),
      price: line.price.toNumber(),
      quantity: line.quantity.toNumber(),
    }),
  );
}

describe('splitOrder', () => {
  it('splits $100 into 60% AAPL and 40% TSLA', () => {
    const stocks = [
      { symbol: 'AAPL', weight: 60 },
      { symbol: 'TSLA', weight: 40 },
    ];

    expect(split(stocks, 100)).toEqual([
      { symbol: 'AAPL', amount: 60, price: 100, quantity: 0.6 },
      { symbol: 'TSLA', amount: 40, price: 100, quantity: 0.4 },
    ]);
  });

  it('uses the partner price instead of the default price', () => {
    const stocks = [
      { symbol: 'AAPL', weight: 50, price: 200 },
      { symbol: 'TSLA', weight: 50 },
    ];

    const [aapl, tsla] = split(stocks, 100);

    expect(aapl).toMatchObject({ price: 200, quantity: 0.25 });
    expect(tsla).toMatchObject({ price: 100, quantity: 0.5 });
  });

  it('uses the default price when the partner price is null', () => {
    const [line] = split([{ symbol: 'AAPL', weight: 100, price: null }], 100);

    expect(line.price).toBe(100);
  });

  it.each([
    [0, 33],
    [3, 33.333],
    [7, 33.3333333],
  ])('rounds the quantity down to %i decimal places', (places, expected) => {
    const stocks = [{ symbol: 'AAPL', weight: 100, price: 3 }];

    const [line] = split(stocks, 100, { quantityDecimalPlaces: places });

    expect(line.quantity).toBe(expected);
  });

  it('rounds down even when the next digit is 9', () => {
    const [line] = split([{ symbol: 'AAPL', weight: 100, price: 1000 }], 1.99);

    expect(line.quantity).toBe(0.001);
  });

  it('gives the leftover cent to the stock that lost the most', () => {
    const stocks = [
      { symbol: 'A', weight: 33.33 },
      { symbol: 'B', weight: 33.33 },
      { symbol: 'C', weight: 33.34 },
    ];

    // Exact cents are 333.3, 333.3 and 333.4, so C gets the extra cent.
    expect(split(stocks, 10).map((line) => line.amount)).toEqual([
      3.33, 3.33, 3.34,
    ]);
  });

  it('gives equal stocks their leftover cents in portfolio order', () => {
    const stocks = ['A', 'B', 'C', 'D'].map((symbol) => ({
      symbol,
      weight: 25,
    }));

    expect(split(stocks, 10.02).map((line) => line.amount)).toEqual([
      2.51, 2.51, 2.5, 2.5,
    ]);
  });

  it('always adds up to the total amount', () => {
    const stocks = [
      { symbol: 'A', weight: 14.2857 },
      { symbol: 'B', weight: 28.5714 },
      { symbol: 'C', weight: 57.1429 },
    ];

    for (let cents = 100_00; cents < 105_00; cents++) {
      const lines = splitOrder(stocks, cents / 100, options);
      const total = lines.reduce(
        (sum, line) => sum + line.amount.times(100).toNumber(),
        0,
      );
      expect(total).toBe(cents);
    }
  });

  it('is exact for weights that floating point cannot add up', () => {
    const stocks = [
      { symbol: 'A', weight: 0.1 },
      { symbol: 'B', weight: 0.2 },
      { symbol: 'C', weight: 99.7 },
    ];

    expect(0.1 + 0.2).not.toBe(0.3);
    expect(split(stocks, 1000).map((line) => line.amount)).toEqual([1, 2, 997]);
  });

  it.each([99.99, 100.01])('rejects weights that add up to %d', (total) => {
    const stocks = [
      { symbol: 'AAPL', weight: 50 },
      { symbol: 'TSLA', weight: total - 50 },
    ];

    expect(() => split(stocks, 100)).toThrow(InvalidOrderError);
  });

  it('rejects an empty portfolio', () => {
    expect(() => split([], 100)).toThrow(/add up to 100/);
  });

  it('rejects the same stock twice', () => {
    const stocks = [
      { symbol: 'AAPL', weight: 50 },
      { symbol: 'AAPL', weight: 50 },
    ];

    expect(() => split(stocks, 100)).toThrow(/AAPL appears more than once/);
  });

  it('rejects an amount too small to buy any shares', () => {
    const stocks = [{ symbol: 'BRK.A', weight: 100, price: 700_000 }];

    expect(() => split(stocks, 100)).toThrow(/BRK.A.*too small/);
  });
});
