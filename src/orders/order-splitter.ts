import { Decimal } from 'decimal.js';

// Enough digits that no calculation here is ever rounded by the library.
const ExactDecimal = Decimal.clone({ precision: 40 });

export interface PortfolioStock {
  symbol: string;
  /** Percentage of the portfolio, e.g. 60 for 60%. */
  weight: number;
  /** Market price sent by the partner. */
  price?: number | null;
}

export interface SplitOptions {
  defaultPrice: number;
  quantityDecimalPlaces: number;
}

export interface SplitLine {
  symbol: string;
  weight: Decimal;
  amount: Decimal;
  price: Decimal;
  quantity: Decimal;
}

/** The request is well formed, but it breaks a business rule. */
export class InvalidOrderError extends Error {}

export function splitOrder(
  stocks: PortfolioStock[],
  totalAmount: number,
  options: SplitOptions,
): SplitLine[] {
  assertUniqueSymbols(stocks);
  assertWeightsAddUpTo100(stocks);

  const amounts = allocateAmounts(stocks, totalAmount);

  return stocks.map((stock, index) => {
    const amount = amounts[index];
    const price = new ExactDecimal(stock.price ?? options.defaultPrice);
    // Rounded down, so an order never exceeds the amount given to the stock.
    const quantity = amount
      .div(price)
      .toDecimalPlaces(options.quantityDecimalPlaces, Decimal.ROUND_DOWN);

    if (quantity.isZero()) {
      throw new InvalidOrderError(
        `The amount for ${stock.symbol} ($${amount.toFixed(2)}) is too small to trade at a price of $${price.toString()}`,
      );
    }
    return {
      symbol: stock.symbol,
      weight: new ExactDecimal(stock.weight),
      amount,
      price,
      quantity,
    };
  });
}

/**
 * Splits the total into whole cents using the largest remainder method:
 * round every share down, then give the leftover cents, one each, to the
 * stocks that lost the most. The parts always add up to the total.
 */
function allocateAmounts(
  stocks: PortfolioStock[],
  totalAmount: number,
): Decimal[] {
  const totalCents = new ExactDecimal(totalAmount).times(100);
  const exactCents = stocks.map((stock) =>
    totalCents.times(stock.weight).div(100),
  );
  const cents = exactCents.map((value) => value.floor());

  const leftoverCents = totalCents.minus(ExactDecimal.sum(...cents)).toNumber();
  const indexesByRemainder = exactCents
    .map((value, index) => ({ index, remainder: value.minus(cents[index]) }))
    .sort((a, b) => b.remainder.comparedTo(a.remainder))
    .map(({ index }) => index);

  for (const index of indexesByRemainder.slice(0, leftoverCents)) {
    cents[index] = cents[index].plus(1);
  }
  return cents.map((value) => value.div(100));
}

function assertUniqueSymbols(stocks: PortfolioStock[]): void {
  const seen = new Set<string>();
  for (const { symbol } of stocks) {
    if (seen.has(symbol)) {
      throw new InvalidOrderError(
        `${symbol} appears more than once in the portfolio`,
      );
    }
    seen.add(symbol);
  }
}

function assertWeightsAddUpTo100(stocks: PortfolioStock[]): void {
  const total = ExactDecimal.sum(0, ...stocks.map((stock) => stock.weight));
  if (!total.equals(100)) {
    throw new InvalidOrderError(
      `Portfolio weights must add up to 100, but they add up to ${total.toString()}`,
    );
  }
}
