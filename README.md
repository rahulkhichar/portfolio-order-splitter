# Portfolio Order Splitter

A REST API that splits one investment amount into separate stock orders, based on a model portfolio.

> **Status:** project setup is done. The order endpoints described below are being built next.

## 1. Problem statement

A **robo-advisor** invests money for its users automatically. It does not ask users to pick stocks one by one. Each user is given a **model portfolio**: a list of stocks, with the percentage of money that should go into each.

When a user invests, somebody has to turn one amount into several orders:

- How much money goes into each stock?
- How many shares is that?
- When can the order run, given that markets are closed on weekends?

This service answers those questions, so the robo-advisor (our partner) does not have to work them out.

### Example

A user invests **$100** in a portfolio of **60% AAPL** and **40% TSLA**. With both stocks priced at $100:

| Stock | Weight | Amount | Price | Shares |
| ----- | ------ | ------ | ----- | ------ |
| AAPL  | 60%    | $60    | $100  | 0.6    |
| TSLA  | 40%    | $40    | $100  | 0.4    |

If the order arrives on a Saturday, it should be executed on Monday.

## 2. What the service must do

**Functional**

1. Accept a model portfolio, a total amount and an order type (`BUY` or `SELL`).
2. Return the amount and number of shares for each stock, and when to execute the orders.
3. Return past orders.
4. Use a fixed price of $100 per stock, unless the partner sends a market price. The partner's price wins.
5. Keep the number of decimal places for shares configurable (for example 3 today, 7 later).

**Technical**

1. Follow RESTful conventions.
2. Log the response time of each request in milliseconds.
3. Support any model portfolio, for both `BUY` and `SELL`.
4. Lose all data when the application restarts.

## 3. Where the difficulty is

- **Money and decimals:** in JavaScript `0.1 + 0.2` is not exactly `0.3`, so amounts need exact decimal arithmetic.
- **Rounding:** splitting $100 three ways gives $33.33 each, and one cent is left over. The parts must still add up to the total.
- **Market days:** the execution time depends on the market's time zone, not the server's.
- **Bad input:** weights that do not add up to 100%, the same stock twice, or a zero price must be rejected with a clear message.

## 4. Tech stack

| Library                             | Why it is used                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| NestJS                              | Application framework: modules, dependency injection, validation             |
| TypeScript                          | Language, in strict mode                                                     |
| TypeORM                             | Entities and database access                                                 |
| sql.js                              | SQLite running in memory, so data is lost on restart as the problem requires |
| class-validator / class-transformer | Request validation                                                           |
| @nestjs/config                      | Settings from environment variables                                          |
| Vitest / Supertest                  | Unit and end-to-end tests                                                    |

No database installation or Docker is needed.

## 5. Run it

Requires Node.js 22.13 or later.

```bash
npm ci
npm run start:dev
```

Check that it is running:

```bash
curl http://localhost:3000/api/v1/health
# {"status":"ok"}
```

The port can be changed with `PORT` (see `.env.example`).

## 6. Test it

```bash
npm test          # unit tests
npm run test:e2e  # end-to-end tests
npm run lint
npm run build
```
