# Encore – Event Ticket Booking System

Encore is a full-stack event ticket booking application. Customers can discover upcoming events, book tickets, and manage their bookings. Administrators can manage events and seats, review bookings, and monitor booking statistics.

## Key features

### Customer features

- Register and sign in with a customer account.
- Browse upcoming events and view event details.
- Search events by name, venue, category, date range, and ticket price.
- Book a positive whole-number quantity of tickets, subject to availability.
- View booking history and cancel eligible bookings before the event starts.
- See a booking confirmation with event and ticket details.

### Admin features

- Create, edit, and delete events, and add seats to existing events.
- View customer bookings with search, status, event, and pagination filters.
- View dashboard statistics and the five latest bookings.
- Use role-protected admin pages and APIs.

Event start times are interpreted in `Asia/Kolkata`. Booking creation checks event availability and records the ticket price at booking time. Booking and cancellation use MongoDB transactions when supported, with a compensation path for deployments where transactions are unavailable.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, Axios |
| Backend | Node.js, Express |
| Database and data access | MongoDB, Mongoose |
| Authentication | JSON Web Tokens (JWT), bcryptjs |
| Testing | Jest and Supertest (backend); Vitest and Testing Library (frontend); `mongodb-memory-server` for integration tests |

## Project architecture

The frontend is a React single-page application. Its pages call shared Axios API clients; the authentication context stores the signed-in session in `sessionStorage` and sends the bearer token with authenticated requests. Protected routes and backend middleware enforce customer and admin roles.

The backend mounts Express routes under `/api`. Controllers translate HTTP requests to service calls, services apply validation and business rules, and Mongoose models represent users, events, and bookings. The event, booking, and authentication routes are defined separately.

## Project folder structure

```text
Event-ticket-booking/
├── backend/
│   ├── config/          # Database connection
│   ├── controllers/     # HTTP handlers
│   ├── middleware/      # Authentication and role authorization
│   ├── models/          # User, Event, and Booking schemas
│   ├── routes/          # API route definitions
│   ├── scripts/         # Admin account seed script
│   ├── services/        # Validation and business logic
│   ├── tests/           # Backend unit tests
│   │   └── integration/ # Isolated MongoDB integration tests
│   └── utils/           # Date/time and transaction helpers
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── pages/
│       ├── routes/
│       ├── services/
│       └── utils/
└── screenshots/
```

The root `screenshots/` directory contains the application screenshots listed below.

## Prerequisites

- Node.js and npm compatible with the versions required by the installed packages. The package manifests do not declare a Node.js `engines` range.
- A MongoDB deployment reachable by the backend. A replica set supports MongoDB transactions; the booking service also has a compensation path when transactions are unavailable.
- A browser for using the frontend.

## Installation and setup

Run commands from the project root unless a directory change is shown. Install backend and frontend dependencies separately:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env` instead of `Copy-Item`.

Configure the backend variables in `backend/.env` as described below, then open a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env` instead. Set the frontend API base URL if it differs from the development default.

Do not commit `.env` files or put credentials in this README. The root `.gitignore` excludes `.env`.

## Environment configuration

Use the provided templates: [backend/.env.example](./backend/.env.example) and [frontend/.env.example](./frontend/.env.example). They are templates only; supply real values privately in your local `.env` files.

### Backend variables

| Variable | Purpose |
| --- | --- |
| `PORT` | Backend HTTP port; the server defaults to port `5000` when this is not set. |
| `MONGODB_URI` | MongoDB connection setting used by the backend. Keep the actual value private. |
| `JWT_SECRET` | Secret used to sign and verify authentication tokens. Set a strong private value. |
| `JWT_EXPIRES_IN` | Token lifetime; the authentication service defaults to `7d` when unset. |
| `CLIENT_URL` | Listed in the backend template as a frontend-origin setting. The current server uses default `cors()` configuration and does not read this variable. |
| `ADMIN_NAME` | Name used by the admin seed script. |
| `ADMIN_EMAIL` | Email used by the admin seed script. |
| `ADMIN_PASSWORD` | Password used by the admin seed script; the script requires at least eight characters. |

### Frontend variable

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Base URL used by the Axios API client. If unset, the client uses `/api`; the Vite development server proxies `/api` to the backend on port `5000`. |

## Running the application

Start the backend from one terminal:

```powershell
cd backend
npm run dev
```

Alternatively, `npm start` starts the backend without watch mode.

Start the frontend from another terminal:

```powershell
cd frontend
npm run dev
```

Open the local URL printed by Vite. In development, the frontend's `/api` requests are proxied to the backend. To create a production frontend bundle, run `npm run build` from `frontend`; `npm run preview` serves that bundle locally. No deployed application is claimed here.

## Admin account setup

The existing `backend/scripts/seedAdmin.js` script can create an admin account using `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` from `backend/.env`. Run it from the `backend` directory:

```powershell
npm run seed:admin
```

The script validates those values, hashes the password with bcrypt, and creates a user with the admin role. If the email already belongs to an admin, it leaves that account unchanged. If it belongs to a customer, the script reports an error; a customer email cannot be reused to create an admin, and the customer's role is not changed. The script disconnects from MongoDB when it finishes. Do not include real admin credentials in source control or this README.

## API documentation

All endpoints are mounted under `/api`. Protected endpoints require an `Authorization: Bearer <token>` header. The role shown below is the role enforced by the backend; `Public` means no authenticated role is required.

| Method | Endpoint | Purpose and important parameters | Access |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Check API availability. | Public |
| `POST` | `/api/auth/register` | Register a customer. Body fields: `name`, `email`, `password`. | Public |
| `POST` | `/api/auth/login` | Sign in. Body fields: `email`, `password`; returns a token and safe user data. | Public |
| `GET` | `/api/events` | List upcoming events. Query parameters: `page`, `limit`. | Public |
| `GET` | `/api/events/search` | Search upcoming events. Query parameters: `eventName`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, `page`, `limit`. Date values use `YYYY-MM-DD`; the end date is included. | Public |
| `GET` | `/api/events/:id` | Get event details by ID. | Public |
| `POST` | `/api/events` | Create an event. Body fields include `eventCode`, `eventName`, `venue`, `category`, `eventDate`, `eventTime`, `ticketPrice`, and `totalSeats`. `availableSeats` is normally system-managed; if supplied, it must equal `totalSeats`. | Admin |
| `PUT` | `/api/events/:id` | Update event fields. `availableSeats` cannot be set directly. | Admin |
| `DELETE` | `/api/events/:id` | Delete an event. Deletion is blocked while confirmed bookings exist. | Admin |
| `POST` | `/api/events/:id/add-seats` | Increase event capacity. Body field: positive whole-number `seats`. | Admin |
| `POST` | `/api/events/:id/book` | Book tickets. Body field: positive whole-number `tickets`. | Customer |
| `GET` | `/api/bookings/me` | Get the signed-in customer's bookings. | Customer |
| `POST` | `/api/bookings/:id/cancel` | Cancel an eligible booking owned by the signed-in customer. Cancellation is not allowed after the event starts. | Customer |
| `GET` | `/api/admin/bookings` | List bookings. Query parameters include `page`, `limit`, `search`, `eventId`, and `status`. | Admin |
| `GET` | `/api/admin/dashboard` | Get dashboard statistics and the five latest bookings. | Admin |

Search supports the event categories `Concert`, `Conference`, `Sports`, and `Theatre`. Event start and upcoming-event comparisons use `Asia/Kolkata`. See the route definitions in [backend/routes/](./backend/routes/) and request handling in [backend/controllers/](./backend/controllers/) for the source of truth.

## Customer workflow

1. Register with a name, email, and password, then sign in.
2. Browse upcoming events, use search filters, and open an event's details.
3. Choose a ticket quantity and submit a booking.
4. Review the confirmation and manage bookings from **My Bookings**.
5. Cancel a confirmed booking before the event start time when eligible.

## Admin workflow

1. Configure the admin variables locally and run the seed command if an admin account needs to be created.
2. Sign in with an admin account to access the dashboard.
3. Create, edit, or delete events and add seats from **Manage Events**.
4. Review customer bookings and booking statistics from the admin pages.

## Application screenshots

The following embeds use the existing filenames exactly:

### Sign in

![Login screen](./screenshots/Login.png.png)

### Events

![Events screen](./screenshots/Events.png.png)

### Ticket booking

![Ticket booking screen](./screenshots/TicketBooking.png.png)

### Booking

![Booking screen](./screenshots/Booking.png.png)

### My bookings

![My bookings screen](./screenshots/MyBookings.png.png)

### Cancel events

![Cancel events screen](./screenshots/CancelEvents.png.png)

### Manage events

![Manage events screen](./screenshots/ManageEvents.png.png)

### Edit event

![Edit event screen](./screenshots/EditEvent.png.png)

### Admin dashboard

![Dashboard screen](./screenshots/Dashboard.png.png)

### Latest bookings

![Latest bookings screen](./screenshots/LatestBookings.png.png)

### View all bookings

![View all bookings screen](./screenshots/ViewallBookings.png.png)

### Confirm all events

![Confirm all events screen](./screenshots/ConfirmallEvents.png.png)

## Testing

Run each command from its package directory.

### Backend unit tests

```powershell
cd backend
npm test
```

### Backend integration tests

```powershell
cd backend
npm run test:integration
```

This command runs the isolated integration suite serially with a disposable in-memory MongoDB replica set.

### Frontend tests, lint, and build

```powershell
cd frontend
npm test
npm run lint
npm run build
```

### Previously verified results

These are previously verified results from earlier project work; they were **not rerun while creating this README**:

- Backend unit tests: **9 suites passed, 139 tests passed**.
- Backend integration tests: **11 tests passed**.
- Frontend tests: **8 files passed, 31 tests passed**.
- Frontend lint: **passed**.
- Frontend production build: **passed**.

## My AI Usage

### Tools used

- **ChatGPT** helped with planning, implementation discussions, debugging, test development, documentation, and review.
- **GitHub Copilot in VS Code** assisted with code exploration, implementation suggestions, test work, and review.

AI suggestions were used as assistance and checked against the application code and available tests. This README describes AI assistance; it is not a full conversation transcript.

### Reflection draft

> I used ChatGPT and GitHub Copilot to help break the assessment work into smaller tasks, understand the existing application, implement and debug selected changes, and develop tests and documentation. I treated AI output as a suggestion rather than an authority: I reviewed the changes against the requirements and used the available tests and build checks to validate the work. The process helped me move faster while reinforcing the importance of understanding and verifying code before relying on it. I will personalize this reflection to accurately describe my own decisions and learning.

## Future improvements

The following are ideas for future work and are not claims about current functionality:

- Add payment processing and electronic ticket delivery.
- Add customer email notifications for booking and cancellation updates.
- Expand accessibility checks and automated browser-level coverage.
- Add production monitoring, operational alerts, and a documented deployment pipeline.

## Assessment Submission Checklist

### Pending before submission

- [ ] Complete AI conversation history in the root `prompts/` folder.
- [ ] Verify Git commit history and required AI co-author trailers.
- [ ] Verify fresh-repository requirements against the assessment.
- [ ] Prepare and include the required test report. The test counts in this README are a summary, not a separate report.

### Included or documented

- [x] Application screenshots: all 12 existing screenshots are embedded above.
- [x] README documentation.
- [x] Backend unit and integration test results are recorded in the Testing section as previously verified results.
