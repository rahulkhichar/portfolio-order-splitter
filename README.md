# Portfolio Order Splitter

A REST API that splits one investment amount into separate stock orders, based on a model portfolio.

## 1. Problem statement

A **robo-advisor** invests money for its users automatically. It does not ask users to pick stocks one by one. Each user is given a **model portfolio**: a list of stocks, with the percentage of money that should go into each.

When a user invests, somebody has to turn one amount into several orders:

- How much money goes into each stock?
- How many shares is that?
- When can the order run, given that markets close every evening and on weekends?

This service answers those questions, so the robo-advisor (our partner) does not have to work them out.

### Example

A user invests **$100** in a portfolio of **60% AAPL** and **40% TSLA**. With both stocks priced at $100:

| Stock | Weight | Amount | Price | Shares |
| ----- | ------ | ------ | ----- | ------ |
| AAPL  | 60%    | $60    | $100  | 0.6    |
| TSLA  | 40%    | $40    | $100  | 0.4    |

If the order arrives on a Saturday, or on a Friday after the market has closed, it should be executed on Monday.

## 2. What the service must do

**Functional**

1. Accept a model portfolio, a total amount and an order type (`BUY` or `SELL`).
2. Return the amount and number of shares for each stock, and when to execute the orders.
3. Return past orders.
4. Use a fixed price of $100 per stock, unless the partner sends a market price. The partner's price wins.
5. Keep the number of decimal places for shares configurable (for example 3 today, 7 later).

**Added beyond the brief**

1. Only known partners can call the API, and every request is signed (API key and HMAC).
2. A partner sees only its own orders.
3. A retried request never creates a second order (idempotency key).
4. Optionally, a partner can call only from its own IP addresses.

**Technical**

1. Follow RESTful conventions.
2. Log the response time of each request in milliseconds.
3. Support any model portfolio, for both `BUY` and `SELL`.
4. Lose all data when the application restarts.

## 3. Run it

Requires Node.js 22.13 or later. No database installation or Docker is needed.

```bash
npm ci
cp .env.example .env   # settings with a demo partner
npm run start:dev
```

In a second terminal, send a signed request as the demo partner:

```bash
npm run partner -- POST /orders '{"type":"BUY","amount":100,"portfolio":[{"symbol":"AAPL","weight":60},{"symbol":"TSLA","weight":40}]}'
npm run partner -- GET /orders
```

For a production build: `npm run build`, then `npm run start:prod`.

### Settings

Settings are environment variables or lines in the `.env` file. Only `PARTNERS` is required, so the API can never start open to everyone. An invalid value stops the application at startup.

| Variable                    | Default            | Meaning                                                                     |
| --------------------------- | ------------------ | --------------------------------------------------------------------------- |
| `PORT`                      | `3000`             | HTTP port                                                                   |
| `QUANTITY_DECIMAL_PLACES`   | `3`                | Decimal places allowed in a share quantity, 0 to 8                          |
| `DEFAULT_STOCK_PRICE`       | `100`              | Price in USD when the partner does not send one                             |
| `MARKET_TIME_ZONE`          | `America/New_York` | Decides which day and time it is for the market                             |
| `MARKET_CLOSE_TIME`         | `16:00`            | Orders from this time on (HH:mm) run on the next trading day                |
| `PARTNERS`                  | none, required     | JSON list of partners, see [Partners](#partners)                            |
| `SIGNATURE_MAX_AGE_SECONDS` | `300`              | How many seconds a signed request stays valid                               |
| `TRUSTED_PROXIES`           | `0`                | Number of proxies in front of the API. With 0, `X-Forwarded-For` is ignored |
| `LOG_LEVEL`                 | `log`              | `error`, `warn`, `log` or `debug`. Response times need `log` or `debug`     |
| `LOG_FORMAT`                | `text`             | `text` or `json`                                                            |

## 4. API

Requests and responses are JSON. The base path is `/api/v1`.

| Method and path   | Purpose                                   |
| ----------------- | ----------------------------------------- |
| `POST /orders`    | Split an amount and save the order        |
| `GET /orders`     | Past orders, newest first                 |
| `GET /orders/:id` | One order                                 |
| `GET /health`     | Checks that the service and database work |

All `/orders` requests must be signed. `/health` is open.

### Partners

Each entry in `PARTNERS` has:

| Field        | Required | Meaning                                                                       |
| ------------ | -------- | ----------------------------------------------------------------------------- |
| `id`         | yes      | Saved on every order. It comes from the API key, never from the request body  |
| `apiKey`     | yes      | Says who is calling. At least 16 characters                                   |
| `secret`     | yes      | Signs requests and is never sent. At least 32 characters                      |
| `allowedIps` | no       | IP addresses or CIDR ranges the partner may call from. Any address if missing |

### Sign a request

| Header            | Value                                                                    |
| ----------------- | ------------------------------------------------------------------------ |
| `X-Api-Key`       | The partner's API key                                                    |
| `X-Timestamp`     | Unix time in seconds                                                     |
| `X-Signature`     | HMAC-SHA256 of the message below with the partner's secret, in hex       |
| `Idempotency-Key` | Only for `POST /orders`: a unique id for this order, 8 to 128 characters |

The message is these five lines joined with `\n`. Leave the idempotency key line empty when it is not sent.

```text
1798372800                  timestamp
POST                        method
/api/v1/orders              path, including any query string
order-0001                  idempotency key
<SHA-256 of the body>       in hex, of the exact bytes sent (empty body for GET)
```

[scripts/partner-request.mjs](scripts/partner-request.mjs) is a working client in plain Node.js that partners can copy.

### Retry safely

Send the same `Idempotency-Key` when retrying after a timeout. The retry needs a new timestamp and signature.

| Situation                              | Result                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------ |
| New key                                | `201`, the order is created                                              |
| Same key, same order                   | `201` with the original order and the header `Idempotent-Replayed: true` |
| Same key, different order              | `422`, nothing is created                                                |
| The first attempt was rejected (`4xx`) | The key was not used up, so it can be sent again                         |

### Use Postman

1. Start the server with the demo partner (section 3).
2. In Postman, choose **Import** and select [postman/portfolio-order-splitter.postman_collection.json](postman/portfolio-order-splitter.postman_collection.json).
3. Send the requests from top to bottom, or run the whole collection.

The collection signs every request for you. To call as another partner, change `apiKey` and `secret` in the collection's variables.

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
npm run partner -- POST /orders '{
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
npm run partner -- GET '/orders?limit=10&offset=0'
```

`200 OK`: `{ "data": [ ...orders ], "total": 1, "limit": 10, "offset": 0 }`

### Get one order

```bash
npm run partner -- GET /orders/25078fb4-6a61-464e-b2bf-59f1432708af
```

### Errors

| Status | When                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `400`  | The request is malformed: missing field, wrong type, unknown field, invalid id, no idempotency key                             |
| `401`  | Unknown API key, wrong signature, or a timestamp that is too old                                                               |
| `403`  | The partner may not call from this IP address                                                                                  |
| `404`  | The order does not exist, or belongs to another partner                                                                        |
| `422`  | A business rule is broken: weights not 100, repeated stock, an amount too small to buy any shares, or a reused idempotency key |

```json
{
  "message": "Portfolio weights must add up to 100, but they add up to 90",
  "error": "Unprocessable Entity",
  "statusCode": 422
}
```

### Logs

The response time of every request is logged to the console, including failed ones. Each line also has the request id and, once known, the partner id:

```text
[OrdersService] [6f1c2a8e-... demo-robo-advisor] Order 25078fb4-... created: BUY, stocks: 2, key order-0001
[ResponseTime] [6f1c2a8e-... demo-robo-advisor] POST /api/v1/orders 201 0.88 ms
```

- **Request id:** returned in the `X-Request-Id` header. A partner can send its own to match its logs with ours.
- **Events:** order created, replayed or rejected, and failed authentication.
- **Never logged:** API keys, secrets, signatures and request bodies.
- **JSON:** set `LOG_FORMAT=json` for one JSON object per line.

## 5. How it works

1. **Authenticate** the partner (`auth/partner-auth.guard.ts`): API key, signature, timestamp, then IP address. New routes are protected by default.
2. **Validate** the request (`dto/create-order.dto.ts`).
3. **Check the idempotency key**. If the order already exists, return it and stop.
4. **Split the amount** in whole cents (`order-splitter.ts`). Each stock's share is rounded down, then the leftover cents go, one each, to the stocks that lost the most. The parts always add up to the total.
5. **Work out the shares**: amount ÷ price, rounded down, so an order never costs more than its amount.
6. **Pick the execution date** (`execution-date.ts`): today if it is a weekday and the market has not closed yet, otherwise the next weekday. The day and time are the market's.
7. **Save** the order and its lines together in one transaction, then return them. A unique index on partner and idempotency key is the final guard against duplicates.

```text
src/
  auth/       signature check for every request
  config/     settings and their validation
  database/   in-memory database and write queue
  health/     health check
  logging/    logger, request ids and response times
  orders/     splitting, execution date, storage and API
  partners/   partner list and IP check
scripts/      example partner client
postman/      Postman collection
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
