# Answers

## 1. What was your approach (thought process) to tackling this project?

I separated the problem into two parts: the calculation and everything around it.

The calculation is where mistakes cost money, so it lives in two plain functions with no framework or database: `splitOrder` and `getExecutionDate`. They are easy to read and test on their own. The API, storage and logging are a thin layer around them.

Four decisions shaped the rest:

- **One order with many lines.** A partner makes one investment, so it is stored and returned as one order with a line per stock. The order and its lines are saved together or not at all.
- **Exact decimals.** Amounts and quantities are calculated with `decimal.js` and stored as text, because floating point cannot represent values like 0.1 exactly.
- **An in-memory database.** Data must not survive a restart. SQLite in memory gives that with no setup, and TypeORM keeps the move to a real database small.
- **Only signed requests from known partners.** The brief does not ask for this, but the API creates orders for money. An API key says who is calling and an HMAC signature proves it, and that nothing was changed on the way. The signature covers the time, method, path, idempotency key and body.

## 2. What assumptions did you make?

- **Weights** are percentages and must add up to exactly 100. The API rejects anything else instead of guessing what the partner meant. Three equal stocks need 33.33, 33.33 and 33.34.
- **Leftover cents** go to the stocks that lost the most in rounding, so the parts always add up to the total.
- **Quantities are rounded down**, for both BUY and SELL. We never buy or sell more than the amount asked for. A small part of the amount can stay uninvested.
- **An amount too small for any shares** rejects the whole order. A partly filled portfolio would no longer match the model.
- **Execution is by day.** The brief only says that markets are open Monday to Friday, so the API returns a date. An order placed at or after 16:00 market time moves to the next trading day, because that day's market has closed. The close time is configurable. Public holidays and early closes are not considered, so an order on a holiday still gets that day's date.
- **The market day and time** are taken from New York time, since the example uses US stocks. This is configurable.
- **The currency** is always USD.
- **SELL** uses the same split as BUY. The service does not know what the user owns, so it cannot check that they hold enough shares.
- **The caller is a partner's server**, not the end customer, so a shared secret can be kept safe there.
- **Idempotency keys** belong to one partner and never expire, because all data is lost on restart anyway. Rejected requests do not use up their key.
- **The IP check is optional** and set per partner, since some partners have no fixed address.
- **Orders are only calculated and recorded.** Nothing is sent to a broker.

## 3. What challenges did you face when creating your solution?

- **Rounding.** Rounding each stock separately can lose or create a cent. Splitting in whole cents with the largest remainder method fixed it. A test checks 500 different totals.
- **A paging bug.** `GET /orders?limit=2` returned one order. Sorting by a column of the joined lines made TypeORM apply the limit to lines instead of orders. The end-to-end test found it, and the lines are now sorted after loading.
- **Duplicate orders.** Checking for the key before saving is not enough when two retries arrive together, so a unique index has the final word. SQLite in memory also has a single connection, where one failed transaction could undo another, so writes run one at a time.
- **Time zones.** Saturday 02:00 in UTC is still Friday in New York. The code first finds the market's own day and time, then checks for the close and the weekend.

## 4. If you were to migrate your code to a fully functional production environment, what changes and controls would you put in place?

**Correctness**

- PostgreSQL with migrations and `numeric` columns, instead of the in-memory database with an automatic schema. The write queue can then go, because the unique index already protects against duplicates across instances.
- An expiry for idempotency keys, agreed with partners.
- A real market calendar with holidays and early closes, and live prices with a record of their source and time.
- A status for each order line (pending, filled, failed) once orders go to a broker.

**Security**

- Partners in the database instead of a setting, with hashed API keys, encrypted secrets from a secret manager, and two active secrets at a time so they can be changed without downtime.
- Rate limits per partner, HTTPS and security headers.
- An audit log of who placed each order.
- Dependency scanning in CI.

**Operations**

- Central log collection (logs already have a request id and a JSON format), plus metrics and alerts on response time and error rate.
- CI that runs lint, build and tests on every change, and gradual rollouts.
- Several instances behind a load balancer. This works once the data is in a shared database.
- Cursor paging for history, because a large `offset` gets slow.

## 5. If you've used LLMs to solve the challenge, how and where, and how did it help?

Yes. I used Claude Code for most of the implementation. I chose the stack (TypeScript, NestJS and TypeORM), and it worked inside that.

- **Project setup:** it created the NestJS project, removed template files that were not needed and set up the in-memory database.
- **Code:** it wrote the splitter, the execution date logic, the API, the partner authentication, the idempotency handling, the logging and the settings validation. The largest remainder method for leftover cents was its suggestion.
- **Tests:** it wrote the unit and end-to-end tests. One of them exposed the paging bug described above, which was in code it had written itself. It also broke the code on purpose in three places to check that the tests noticed.
- **Documentation:** it drafted the README and this file.

It helped most with speed and with edge cases, such as time zones, repeated stocks in different letter case, and amounts too small to buy any shares.
