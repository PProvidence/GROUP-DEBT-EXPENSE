# Group Debt Expense

Production-grade group expense and debt settlement system inspired by Splitwise, built with NestJS, Next.js, PostgreSQL, Prisma, Docker, and TypeScript.

The implementation prioritizes correctness, auditability, and clean boundaries over shortcuts. Financial history is preserved, money is represented with decimal-safe minor-unit conversion, and balance computation is derived from immutable ledger records.

## Architecture

```text
GROUP-DEBT-EXPENSE
├── apps
│   ├── api      NestJS REST API, Prisma, auth, financial transactions
│   └── web      Next.js App Router frontend
├── packages
│   └── domain   Money parsing, split validation, debt engine
├── docker-compose.yml
└── .github/workflows/ci.yml
```

Why this structure:

- `packages/domain` isolates the money and debt algorithms from HTTP/database concerns.
- `apps/api` owns persistence, authentication, authorization, transactions, and API contracts.
- `apps/web` owns user workflows and caches API reads with TanStack Query.
- The monorepo keeps shared types and algorithm tests close without coupling UI to database internals.

## Core Domain Model

- `users`: identity, profile, password hash.
- `groups`: currency, creator, balance version.
- `group_members`: many-to-many users/groups with roles, invitations, join/remove history.
- `expenses`: active or voided financial events. Updates create replacement records rather than mutating history destructively.
- `expense_splits`: one participant row per expense.
- `settlements`: debtor-to-creditor repayments, including partial payments.
- `balance_caches`: optional optimization table for future materialized balances. Current balances are derived from the ledger for correctness.
- `refresh_tokens`: HMAC digests of opaque refresh tokens.

## Money Strategy

The system never uses JavaScript floating point math for money.

Incoming strings like `12000.50` are parsed into integer minor units (`1200050n`) inside the domain package. Values are persisted as PostgreSQL `DECIMAL(18,2)` through Prisma, then converted back to minor units for calculation.

Rounding:

- Equal splits allocate the base amount to every participant and distribute residual kobo/cents deterministically by sorted user id.
- Percentage splits use basis points and largest-remainder allocation.
- Custom splits must sum exactly to the expense amount.

## Balance Formula

Balances are claims against the group ledger:

```text
expense payer:     + expense amount
expense split:     - owed share
settlement payer:  + settlement amount
settlement receiver:- settlement amount
```

Positive balance means the user is owed money. Negative balance means the user owes money. The sum of all balances must always be zero. The domain engine throws if a ledger is not zero-sum.

Example:

```text
Ada pays ₦12,000 for Ada, Ben, Chi equally

Ada +8,000
Ben -4,000
Chi -4,000

Ben pays Ada ₦2,000

Ada +6,000
Ben -2,000
Chi -4,000
```

## Debt Simplification Algorithm

Step 1: compute net balances from expenses and settlements.

Step 2: split users into creditors and debtors.

Step 3: sort creditors by descending credit and debtors by descending absolute debt.

Step 4: greedily match the largest debtor to the largest creditor:

```text
amount = min(debtorDebt, creditorCredit)
debtor pays creditor amount
reduce both sides
continue until all balances are zero
```

Complexity:

- Balance calculation: `O(E + S + P)`, where `E` is expenses, `S` is settlements, and `P` is split rows.
- Greedy simplification: `O(U log U + T)`, where `U` is users and `T` is generated transfers.

Correctness guarantees:

- Every generated settlement moves value from a debtor to a creditor.
- Total outgoing debtor payments equal total incoming creditor receipts.
- The resulting settlement set preserves the exact net balances.
- The algorithm never creates or destroys money.

Trade-offs:

- Greedy is fast, deterministic, simple to audit, and usually produces at most `nonZeroUsers - 1` transfers.
- Exact minimum transaction count can require backtracking/subset search and becomes expensive as group size grows.
- Network flow and min-cash-flow variants can model richer constraints, but they add complexity that is not justified for ordinary group expenses.
- Exact optimal balancing matters when transaction count has direct cost, regulatory constraints, or very large settlement batches. For collaborative expense groups, greedy gives the right operational trade-off.

## Transactional Integrity

Financial writes run inside database transactions with `Serializable` isolation and a row-level lock on the target group:

```sql
SELECT id FROM groups WHERE id = $groupId FOR UPDATE
```

This serializes concurrent expense/settlement writes for one group while allowing independent groups to proceed concurrently.

The API validates:

- group membership before reads/writes
- payer and participants are active group members
- split totals equal expense totals
- settlement payer is currently a debtor
- settlement receiver is currently a creditor
- settlement amount does not overpay current debt
- settlement creator is the payer or a group admin/owner

## Caching And Scale

Current implementation derives balances dynamically from normalized ledger tables. For 10 to 100 members and thousands of expense split rows, this remains simple and reliable with the included indexes.

Scaling path:

- Keep ledger tables as source of truth.
- Use `groups.balance_version` to invalidate cached reads.
- Populate `balance_caches` transactionally after financial writes for hot groups.
- Add materialized views for reporting-heavy workloads.
- Move expensive export/report generation to background jobs.
- Partition ledger tables by group or time only when data volume justifies it.

Indexes are included for:

- user memberships
- group expense listing
- group settlement listing
- split lookups by user
- balance cache version lookups
- refresh token digest lookups

## API Overview

Base URL: `http://localhost:3001/api/v1`

Auth:

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET /auth/me`

Groups:

- `POST /groups`
- `GET /groups`
- `GET /groups/:groupId`
- `GET /groups/:groupId/members`
- `POST /groups/:groupId/invitations`
- `PATCH /groups/:groupId/members/:memberUserId`
- `DELETE /groups/:groupId/members/:memberUserId`

Expenses:

- `GET /groups/:groupId/expenses?page=1&pageSize=25`
- `POST /groups/:groupId/expenses`
- `PATCH /groups/:groupId/expenses/:expenseId`
- `DELETE /groups/:groupId/expenses/:expenseId`

Balances:

- `GET /groups/:groupId/balances`
- `GET /groups/:groupId/balances/simplified`

Settlements:

- `GET /groups/:groupId/settlements?page=1&pageSize=25`
- `POST /groups/:groupId/settlements`

Example create expense:

```json
{
  "title": "Dinner",
  "amount": "12000.00",
  "payerId": "user_id",
  "splitType": "EQUAL",
  "participants": ["user_a", "user_b", "user_c"]
}
```

Example custom split:

```json
{
  "title": "Hotel",
  "amount": "45000.00",
  "payerId": "user_a",
  "splitType": "CUSTOM",
  "splits": [
    { "userId": "user_a", "amount": "15000.00" },
    { "userId": "user_b", "amount": "15000.00" },
    { "userId": "user_c", "amount": "15000.00" }
  ]
}
```

## Frontend

Implemented screens:

- Login and register
- Dashboard group list
- Group detail
- Member invitation
- Add expense form
- Balances view
- Simplified settlement view
- Settlement form
- Settlement history

The UI uses Next.js App Router, React Hook Form, Zod, TanStack Query, Tailwind CSS, and local shadcn-style primitives in `apps/web/src/components/ui`.

## Security

Implemented:

- JWT access tokens
- opaque refresh tokens stored as HMAC digests
- bcrypt password hashing
- route protection through Passport JWT guards
- group membership authorization
- role checks for group management
- validation through DTOs and Zod
- Helmet
- CORS allowlist
- rate limiting
- settlement overpayment prevention

Threat model notes:

- A stolen access token grants temporary API access until expiration.
- A stolen refresh token grants refresh capability until revoked or expired.
- A leaked database does not reveal passwords or raw refresh tokens.
- Frontend validation improves UX only; backend validation is authoritative.

## Local Setup

Prerequisites:

- Node.js 20+
- npm 10+
- Docker and Docker Compose

Create environment file:

```bash
cp .env.example .env
```

Install dependencies:

```bash
npm install
```

Run PostgreSQL:

```bash
docker compose up -d postgres
```

Generate Prisma client and migrate:

```bash
npm run prisma:generate
npm run prisma:migrate:deploy
```

Seed sample data:

```bash
npm run seed
```

Run API:

```bash
npm run dev:api
```

Run web:

```bash
npm run dev:web
```

Open:

- Web: `http://localhost:3000`
- API health: `http://localhost:3001/api/v1/health`

Seed login:

```text
providentialprov1@gmail.com
Password123!
```

## Docker

Run the full stack:

```bash
docker compose up --build
```

Apply seed data inside the API container:

```bash
docker compose exec api npm run seed -w @group-expense/api
```

## Testing

Unit tests:

```bash
npm run test:unit
```

API integration tests:

```bash
npm run test:e2e
```

Web E2E tests:

```bash
npm run test:e2e -w @group-expense/web
```

CI runs:

- install
- Prisma generate
- migrations
- type checks
- unit tests
- API integration tests
- builds

## Screenshots

Screenshots are generated by running the Next.js app and Playwright flow. After running:

```bash
npm run test:e2e -w @group-expense/web
```

Open `apps/web/playwright-report/index.html`.

## Production Notes

Before production:

- use managed PostgreSQL with backups and point-in-time recovery
- rotate JWT secrets through a secret manager
- set a strict CORS origin
- enforce HTTPS at the edge
- add structured logging and request IDs
- add audit log tables for admin actions
- monitor transaction retries caused by serializable conflicts
- add background jobs for exports and notifications
- add WebSockets or SSE if real-time balance updates are required

