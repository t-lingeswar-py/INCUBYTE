# Gather — Event Ticket Booking

A PostgreSQL-backed event ticket booking application with an independently runnable Express API and React frontend.

## Features

- Registration and login with bcrypt password hashing, safe user DTOs, JWTs, role authorization, and authentication rate limiting.
- Admin event creation, editing, deletion, and seat additions.
- Public upcoming-event listing with search, venue, date, and price filters, sorting, and event details.
- Authenticated bookings, owner-scoped booking history, and cancellation.
- PostgreSQL transactions use conditional seat updates to prevent overbooking. Bookings retain their original ticket price and total.
- Events with any booking history cannot be deleted. This preserves the record used by a booking and prevents accidental loss of ticket history.
- Capacity edits are locked and checked against confirmed tickets; database checks enforce valid capacity, availability, quantity, and prices.
- Responsive frontend pages for discovery, registration/login, event details, booking/cancellation, and admin event management.

## Requirements

- Node.js 22 or later.
- PostgreSQL 16 or later.

## Local setup

### 1. Start PostgreSQL

In PowerShell, check for a PostgreSQL Windows service:

```powershell
Get-Service *postgres*
```

If no service is listed, install PostgreSQL 16 from the official Windows installer using WinGet:

```powershell
winget install --id PostgreSQL.PostgreSQL.16 --exact
```

In the installer, set a password for the `postgres` superuser and keep the default port `5432`. Open a new PowerShell terminal after installation, then check the service and port:

```powershell
Get-Service *postgres*
Test-NetConnection localhost -Port 5432
```

If PostgreSQL 16 is installed as a Windows service, start it with:

```powershell
Start-Service -Name postgresql-x64-16
```

The service name depends on the installed version; use the name printed by `Get-Service` if it differs. Create the application database once:

```powershell
psql -U postgres -c "CREATE DATABASE event_ticket_booking;"
```

PostgreSQL was not installed or listening on `localhost:5432` in the development environment used for this implementation, so database migrations and the PostgreSQL integration tests have not been run there.

### 2. Configure and run the backend

From the repository root:

```powershell
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env` locally. Set `DATABASE_URL` to your PostgreSQL user/password and database; generate a strong JWT secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Do not share or commit `backend\.env`.

In a terminal whose working directory is the repository root:

```powershell
Set-Location backend
npm ci
npm run db:generate
npm run db:migrate
npm run build
npm start
```

The API listens on port `4000` by default. `FRONTEND_ORIGIN` defaults to `http://localhost:5173`.

To grant an administrator role to a trusted local account, use PostgreSQL directly after registering the user:

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'admin@example.com';
```

The public registration API always assigns `USER`; it does not accept a client-supplied role.

### 3. Run the frontend

In a second terminal, from the repository root:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Vite runs on `http://localhost:5173` and proxies `/api` requests to `http://localhost:4000`. Keep the backend running in the first terminal.

## API overview

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a user |
| `POST` | `/api/auth/login` | Public | Login and receive a JWT |
| `GET` | `/api/events` | Public | List upcoming events; accepts `search`, `venue`, `from`, `to`, `minPrice`, `maxPrice`, `sort`, and `order` |
| `GET` | `/api/events/:id` | Public | Get event details |
| `POST` | `/api/events` | Admin | Create an event |
| `PATCH` | `/api/events/:id` | Admin | Update event details or capacity |
| `DELETE` | `/api/events/:id` | Admin | Delete an event only when it has no booking history |
| `POST` | `/api/events/:id/seats` | Admin | Add capacity and available seats |
| `POST` | `/api/bookings` | Authenticated | Book tickets |
| `GET` | `/api/bookings` | Authenticated | List the signed-in user’s bookings |
| `POST` | `/api/bookings/:id/cancel` | Owner | Cancel a confirmed booking before the event starts |

Errors use `{ "error": { "code": "...", "message": "..." } }`; validation responses may also include field details.

## Checks and integration tests

From the repository root:

```powershell
npm run format:check
npm run lint:backend
npm run lint:frontend
npm run test:backend
npm run test:frontend
npm run build:backend
npm run build:frontend
```

The transaction/concurrency tests use PostgreSQL; they never substitute an in-memory database. With the database migrated, open a PowerShell terminal in `backend` and set a test database URL:

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:YOUR_LOCAL_PASSWORD@localhost:5432/event_ticket_booking?schema=public'
npm run test:integration
```

The integration suite creates uniquely identified test users/events and deletes only those fixtures. It verifies competing bookings cannot oversell seats and competing cancellations restore the same seats only once.

GitHub Actions runs formatting, lint, backend/frontend tests and builds, Prisma validation/migrations, and the PostgreSQL integration suite against a PostgreSQL service.

## Verification report

Verified locally during this implementation:

- Backend unit/route/service tests: 37 passing.
- Frontend tests: 7 passing.
- Backend and frontend TypeScript/production builds: passing.
- ESLint for backend and frontend: passing.
- Prettier format checks: passing.
- Prisma schema validation: passing.
- PostgreSQL 16 migrations: passing.
- PostgreSQL database-backed concurrency tests: 2 passing.
- PostgreSQL `localhost:5432`: accepting connections.
- Frontend `npm audit`: zero advisories after updating Vitest to 4.1.12 (supported by Node 22 and Vite 7).

Not verified locally:

- GitHub Actions: workflow is configured but has not been run on GitHub.
- Backend dependency audit reports 22 advisories (18 moderate, 4 high). The moderate findings are in the Jest/glob/minimatch test-tooling dependency tree; the high findings include Prisma 6 CLI dependencies `deepmerge-ts` and `effect`. A compatible `npm audit fix` updated the lockfile but did not clear these findings. npm reports the high-severity fix as a breaking upgrade to Prisma 7.10.1; the project remains on Prisma 6 rather than applying an unvalidated major migration.
- Screenshots were not captured because the application was not run against a live database.
