# ClubHub

A full-stack event management and registration platform for college clubs. Admins create events and manage attendees; students browse events, register in one click and get a confirmation email.

**Live demo:** _add your Render link here_
**Admin demo login:** _optional: add a demo admin email and password for recruiters_

![ClubHub home page](screenshots/home.png)

## Why I built it

Clubs often collect sign-ups through WhatsApp messages and Google Forms. Nobody knows how many seats are left, people register twice, and organisers count names by hand. ClubHub puts everything in one place: live seat counts, duplicate protection, attendee lists and email confirmations. The idea comes from coordinating events as Design Team Lead at my college's international club.

## Features

**For students**
- Sign up and log in securely
- Browse upcoming events with live seat counts and countdowns
- Register and cancel in one click, with a confirmation email
- Search, sort (soonest or most seats left) and filter (all, seats left, my events)
- Event details pop-up with **Add to calendar** (.ics file) and **Copy details**

**For admins**
- Create and delete events with a seat limit
- View the attendee list for each event
- Export attendees as a CSV file for check-in
- Dashboard stats: total events, registrations and percentage of seats filled

**General**
- Role-based access control (admin and student)
- Seat limits enforced on the server, duplicate registrations blocked
- Seat counts refresh automatically every 15 seconds
- Dark mode, responsive layout and loading placeholders

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Frontend | HTML, CSS, vanilla JavaScript | Lightweight and no build step. The page is built with `textContent`, which prevents XSS. |
| Backend | Node.js + Express | REST API with middleware for authentication and roles. |
| Database | PostgreSQL | Relational data (users, events, registrations) with constraints and joins. |
| Auth | bcryptjs + JSON Web Tokens | Passwords are hashed, and each request is verified with a signed token. |
| Email | Nodemailer | Registration confirmations. It prints to the terminal if SMTP isn't configured. |
| Deployment | Render | Web service plus managed PostgreSQL. |

## Project structure

```
clubhub/
├── server.js              # Starts Express, mounts routes, serves the frontend
├── db.js                  # PostgreSQL connection pool
├── schema.sql             # Table definitions
├── middleware/
│   └── auth.js            # JWT check (authenticate) and admin check (requireAdmin)
├── routes/
│   ├── auth.js            # Register and login
│   └── events.js          # Events, registrations, attendees, CSV export
├── public/
│   ├── index.html         # Page structure
│   ├── style.css          # Styling and dark mode
│   └── app.js             # Frontend logic and API calls
├── .env.example           # Template for environment variables
└── package.json
```

## Getting started

### Prerequisites
- Node.js 18 or higher
- PostgreSQL installed and running

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/YOUR_USERNAME/clubhub.git
   cd clubhub
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Create the database and tables**
   ```bash
   psql -U postgres -c "CREATE DATABASE clubhub;"
   psql -U postgres -d clubhub -f schema.sql
   ```

4. **Create your `.env` file** (copy `.env.example` and fill it in)
   ```bash
   cp .env.example .env
   ```

5. **Start the server**
   ```bash
   npm start
   ```
   Open http://localhost:3000

### Environment variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string, e.g. `postgres://postgres:password@localhost:5432/clubhub` |
| `JWT_SECRET` | Long random string used to sign login tokens |
| `ADMIN_CODE` | Secret code that lets someone create an admin account at signup |
| `PORT` | Server port (default 3000) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Optional. If empty, confirmation emails are printed in the terminal. |

### Creating an admin account
Sign up with your normal details and enter the value of `ADMIN_CODE` in the admin code box. Without the code, the account is a student account.

## API reference

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create an account |
| POST | `/api/auth/login` | Public | Log in and receive a JWT |
| GET | `/api/events` | Public | List events with seat counts (and your registration status if logged in) |
| POST | `/api/events` | Admin | Create an event |
| DELETE | `/api/events/:id` | Admin | Delete an event |
| POST | `/api/events/:id/register` | Logged in | Register for an event |
| DELETE | `/api/events/:id/register` | Logged in | Cancel your registration |
| GET | `/api/events/:id/attendees` | Admin | List attendees (`?format=csv` for a CSV file) |

Protected routes expect the header `Authorization: Bearer <token>`.

## Database design

```
users            events                registrations
-----            ------                -------------
id (PK)          id (PK)               id (PK)
name             title                 user_id  -> users.id
email (unique)   description           event_id -> events.id
password_hash    location              created_at
role             event_date            UNIQUE (user_id, event_id)
created_at       capacity
                 created_by -> users.id
```

## Security and design decisions

- **Password hashing:** passwords are hashed with bcrypt and never stored in plain text.
- **Token authentication:** the server issues a JWT at login, and middleware verifies it on every protected request.
- **Authorisation on the server:** admin-only routes are checked by `requireAdmin`. Hiding buttons in the UI is only a convenience, not the security.
- **SQL injection prevention:** every query uses parameters (`$1`, `$2`) instead of string concatenation.
- **XSS prevention:** the frontend writes user-provided text with `textContent`, never `innerHTML`.
- **Generic login errors:** the same message is shown for a wrong email or a wrong password, so attackers can't tell which was wrong.
- **Admin signup protection:** admin accounts require a secret code held only in the server's environment.
- **Race-safe seat limits:** registration is a single atomic `INSERT ... SELECT ... WHERE count < capacity`, so two people can't take the last seat at the same time.
- **Duplicate protection:** a `UNIQUE (user_id, event_id)` constraint in the database blocks double registration, and the API converts that error into a clear message.
- **Email failures never block registration:** sending is handled separately and errors are only logged.

## Deployment (Render)

1. Push the project to GitHub.
2. On Render, create a **PostgreSQL** database and copy its internal connection URL.
3. Create a **Web Service** from your GitHub repository:
   - Build command: `npm install`
   - Start command: `npm start`
4. Add environment variables: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_CODE` and `NODE_ENV=production`.
5. Run `schema.sql` once against the Render database (using the external connection URL with `psql`).
6. Open the Render URL and test signup, event creation and registration.

## Screenshots

| Student view | Admin view |
|---|---|
| ![Student](screenshots/student.png) | ![Admin](screenshots/admin.png) |

| Event details | Attendee list |
|---|---|
| ![Details](screenshots/details.png) | ![Attendees](screenshots/attendees.png) |

## Future improvements

- Edit events and upload event images
- Rate limiting on login to slow down brute-force attempts
- Block registration for past events on the server
- Automated tests with Jest and Supertest
- Waiting list when an event is full
- QR code check-in at the event

## Author
Niki

