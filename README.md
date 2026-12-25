# Portfolio Order Splitter

A REST API that splits one investment amount into separate stock orders, based on a model portfolio.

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

## 3. Run it

Requires Node.js 22.13 or later. No database installation or Docker is needed.

```bash
npm ci
npm run start:dev
```

For a production build: `npm run build`, then `npm run start:prod`.

### Settings

All settings are optional environment variables. They can also go in a `.env` file (see `.env.example`). An invalid value stops the application at startup.

| Variable                  | Default            | Meaning                                            |
| ------------------------- | ------------------ | -------------------------------------------------- |
| `PORT`                    | `3000`             | HTTP port                                          |
| `QUANTITY_DECIMAL_PLACES` | `3`                | Decimal places allowed in a share quantity, 0 to 8 |
| `DEFAULT_STOCK_PRICE`     | `100`              | Price in USD when the partner does not send one    |
| `MARKET_TIME_ZONE`        | `America/New_York` | Decides which day it is for the market             |

## 4. API

Requests and responses are JSON. The base path is `/api/v1`.

| Method and path   | Purpose                                   |
| ----------------- | ----------------------------------------- |
| `POST /orders`    | Split an amount and save the order        |
| `GET /orders`     | Past orders, newest first                 |
| `GET /orders/:id` | One order                                 |
| `GET /health`     | Checks that the service and database work |

### Create an order

| Field                | Type   | Required | Rules                                                |
| -------------------- | ------ | -------- | ---------------------------------------------------- |
| `type`               | string | yes      | `BUY` or `SELL`                                      |
| `amount`             | number | yes      | USD, 0.01 to 1,000,000,000, at most 2 decimals       |
| `portfolio`          | array  | yes      | 1 to 500 stocks                                      |
| `portfolio[].symbol` | string | yes      | For example `AAPL`; letter case does not matter      |
| `portfolio[].weight` | number | yes      | Percentage, at most 4 decimals; must add up to 100   |
| `portfolio[].price`  | number | no       | USD, 0.01 or more; used instead of the default price |

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H 'Content-Type: application/json' \
  -d '{
    "type": "BUY",
    "amount": 100,
    "portfolio": [
      { "symbol": "AAPL", "weight": 60 },
      { "symbol": "TSLA", "weight": 40, "price": 210.5 }
    ]
  }'
```

`201 Created`

```json
{
  "id": "25078fb4-6a61-464e-b2bf-59f1432708af",
  "type": "BUY",
  "amount": 100,
  "executionDate": "2026-12-28",
  "createdAt": "2026-12-26T15:50:06.755Z",
  "lines": [
    {
      "symbol": "AAPL",
      "weight": 60,
      "amount": 60,
      "price": 100,
      "quantity": 0.6
    },
    {
      "symbol": "TSLA",
      "weight": 40,
      "amount": 40,
      "price": 210.5,
      "quantity": 0.19
    }
  ]
}
```

### List past orders

`limit` is 1 to 100 (default 20). `offset` skips that many orders (default 0).

```bash
curl 'http://localhost:3000/api/v1/orders?limit=10&offset=0'
```

`200 OK`: `{ "data": [ ...orders ], "total": 1, "limit": 10, "offset": 0 }`

### Get one order

```bash
curl http://localhost:3000/api/v1/orders/25078fb4-6a61-464e-b2bf-59f1432708af
```

### Errors

| Status | When                                                                                                 |
| ------ | ---------------------------------------------------------------------------------------------------- |
| `400`  | The request is malformed: missing field, wrong type, unknown field, invalid id                       |
| `404`  | The order does not exist                                                                             |
| `422`  | A business rule is broken: weights not 100, repeated stock, or an amount too small to buy any shares |

```json
{
  "message": "Portfolio weights must add up to 100, but they add up to 90",
  "error": "Unprocessable Entity",
  "statusCode": 422
}
```

### Response times

Every request is logged to the console, including failed ones:

```text
[ResponseTime] POST /api/v1/orders 201 0.88 ms
```

## 5. How it works

1. **Validate** the request (`dto/create-order.dto.ts`).
2. **Split the amount** in whole cents (`order-splitter.ts`). Each stock's share is rounded down, then the leftover cents go, one each, to the stocks that lost the most. The parts always add up to the total.
3. **Work out the shares**: amount ÷ price, rounded down, so an order never costs more than its amount.
4. **Pick the execution date** (`execution-date.ts`): today from Monday to Friday, otherwise the next Monday, using the market's calendar day.
5. **Save** the order and its lines together in one transaction, then return them.

```text
src/
  common/     response time logging
  config/     settings and their validation
  database/   in-memory database
  health/     health check
  orders/     splitting, execution date, storage and API
test/         end-to-end tests
```

The assumptions behind these choices are in [ANSWERS.md](ANSWERS.md).

## 6. Test it

```bash
npm test          # unit tests
npm run test:e2e  # end-to-end tests
npm run lint
npm run build
```

## 7. Libraries

| Library                             | Why it is used                                                   |
| ----------------------------------- | ---------------------------------------------------------------- |
| NestJS (with Express)               | Application framework: routing, dependency injection, validation |
| TypeScript                          | Language, in strict mode                                         |
| TypeORM                             | Entities and database access                                     |
| sql.js                              | SQLite in memory, so data is lost on restart as required         |
| decimal.js                          | Exact decimal arithmetic for money and quantities                |
| class-validator / class-transformer | Request and settings validation                                  |
| @nestjs/config                      | Settings from environment variables                              |
| Vitest / Supertest                  | Unit and end-to-end tests                                        |
| oxlint / Prettier                   | Linting and formatting                                           |
