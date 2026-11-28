# ClubHub

Full-stack event management and registration platform. Admins create events; students log in, browse and register. Admins view attendee lists and export CSV. Registration sends a confirmation email.

**Stack:** HTML/CSS/JavaScript (frontend), Node.js + Express (REST API), PostgreSQL, bcrypt + JWT (auth), Nodemailer (email), deployed on Render.

## Run locally
1. Install Node 18+ and PostgreSQL. Create a database: `createdb clubhub`
2. `npm install`
3. `cp .env.example .env` and fill in `DATABASE_URL`, `JWT_SECRET`, `ADMIN_CODE`
4. `npm run db:init` (creates the tables from schema.sql)
5. `npm start`, then open http://localhost:3000
6. Sign up as a student, then sign up again with a different email and the ADMIN_CODE to get an admin account.

## API
| Method | Route | Access |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | public |
| GET | /api/events | public (shows your registration status if logged in) |
| POST / DELETE | /api/events, /api/events/:id | admin |
| POST / DELETE | /api/events/:id/register | logged in |
| GET | /api/events/:id/attendees (?format=csv) | admin |

## Deploy on Render (free)
1. Push to GitHub. 2. Render: New > PostgreSQL, copy the Internal Database URL.
3. Render: New > Web Service from your repo. Build: `npm install`, Start: `npm start`.
4. Add env vars: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_CODE`, `NODE_ENV=production`.
5. Run schema.sql once against the database (Render's PSQL command, or `psql <external url> -f schema.sql`).

## How it works (for interviews)
- **Passwords:** hashed with bcrypt (10 salt rounds), never stored in plain text.
- **Login:** the server returns a JWT; the frontend sends it in the `Authorization` header on every request; middleware verifies it.
- **Roles:** `authenticate` checks you are logged in (401), `requireAdmin` checks the role (403). The server enforces this, hiding buttons in the UI is only convenience.
- **SQL injection:** all queries use parameters ($1, $2), never string concatenation.
- **XSS:** the frontend uses `textContent`, so event titles can't inject HTML.
- **Seat limit:** registration is one atomic `INSERT ... SELECT ... WHERE count < capacity`, so two people can't take the last seat at once.
- **Duplicates:** a `UNIQUE(user_id, event_id)` constraint stops double registration; the API turns error code 23505 into a clear message.
- **Joins and aggregation:** the event list uses LEFT JOIN + COUNT + GROUP BY to compute seats taken.
- **Email failures** are caught separately so a mail problem never blocks registration.

## Ideas to extend
Rate limiting on login (express-rate-limit), event editing, search and filters, QR check-in, tests with Jest + Supertest.
