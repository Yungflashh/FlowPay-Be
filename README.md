# FlowPay Backend API

**FlowPay** is a production-ready repayment scheduling and payment orchestration system built with Node.js, Express, TypeScript, and MongoDB. It integrates with Paystack for payment processing.

---

## Tech Stack

- **Runtime**: Node.js + TypeScript
- **Framework**: Express.js
- **Database**: MongoDB + Mongoose
- **Auth**: JWT (JSON Web Tokens)
- **Payments**: Paystack
- **Jobs**: node-cron
- **Logging**: Winston
- **Security**: Helmet, CORS, Rate Limiting, bcrypt

---

## Getting Started

### Prerequisites
- Node.js v18+
- MongoDB (local or Atlas)
- Paystack account (test keys are fine)

### Installation

```bash
cd backend
cp .env.example .env
# Fill in your values in .env
npm install
npm run build
npm start
```

### Development
```bash
npm run dev
```

---

## Environment Variables

| Variable | Description |
|----------|-------------|
| `PORT` | Server port (default: 5000) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing JWTs (min 32 chars) |
| `JWT_EXPIRES_IN` | Token expiry (e.g. `7d`) |
| `PAYSTACK_SECRET_KEY` | Your Paystack secret key |
| `PAYSTACK_PUBLIC_KEY` | Your Paystack public key |
| `WEBHOOK_SECRET` | Webhook verification secret |
| `FRONTEND_URL` | Allowed CORS origin |
| `NODE_ENV` | `development` or `production` |

---

## API Endpoints

Base URL: `http://localhost:5000/api`

### Health Check
```
GET /health
```
Returns server status, version, and timestamp.

---

### Auth Routes — `/api/auth`

#### Register
```
POST /api/auth/register
```
**Body:**
```json
{
  "businessName": "Acme Corp",
  "email": "admin@acme.com",
  "password": "securepass123",
  "phone": "+2348012345678"
}
```
**Response:** JWT token + user object

---

#### Login
```
POST /api/auth/login
```
**Body:**
```json
{
  "email": "admin@acme.com",
  "password": "securepass123"
}
```
**Response:** JWT token + user object

---

#### Get Profile
```
GET /api/auth/profile
Authorization: Bearer <token>
```

---

#### Update Profile
```
PUT /api/auth/profile
Authorization: Bearer <token>
```
**Body:**
```json
{
  "businessName": "New Name",
  "phone": "+2348099999999"
}
```

---

#### Change Password
```
PUT /api/auth/change-password
Authorization: Bearer <token>
```
**Body:**
```json
{
  "currentPassword": "oldpass123",
  "newPassword": "newpass456"
}
```

---

### Plan Routes — `/api/plans`

All routes require: `Authorization: Bearer <token>`

#### Create Repayment Plan
```
POST /api/plans
```
**Body:**
```json
{
  "customerName": "John Doe",
  "customerEmail": "john@example.com",
  "customerPhone": "+2348011111111",
  "totalAmount": 300000,
  "installmentAmount": 100000,
  "totalInstallments": 3,
  "frequency": "monthly",
  "notes": "Device repayment plan",
  "startDate": "2024-02-01"
}
```
**Response:** Plan object + Paystack authorization URL

**Note:** `installmentAmount × totalInstallments` must equal `totalAmount`

**Frequencies:** `daily` | `weekly` | `biweekly` | `monthly`

---

#### Authorize Plan (after Paystack callback)
```
POST /api/plans/authorize
```
**Body:**
```json
{
  "planId": "64abc123...",
  "reference": "FP_INIT_1234567_ABCDEF"
}
```

---

#### List Plans
```
GET /api/plans?status=active&page=1&limit=10&search=john
```
**Query Params:**
- `status` — `active | paused | completed | failed | cancelled`
- `page` — Page number (default: 1)
- `limit` — Results per page (default: 10)
- `search` — Search by customer name or email

---

#### Get Dashboard Stats
```
GET /api/plans/dashboard
```
**Response:** Status counts, total revenue, total portfolio, recent plans, recent attempts

---

#### Get Plan by ID
```
GET /api/plans/:id
```
**Response:** Full plan details + all payment attempts

---

#### Pause Plan
```
PATCH /api/plans/:id/pause
```
Only works on `active` plans.

---

#### Resume Plan
```
PATCH /api/plans/:id/resume
```
Only works on `paused` plans. Recalculates next charge date.

---

#### Cancel Plan
```
PATCH /api/plans/:id/cancel
```
Works on `active`, `paused`, or `failed` plans.

---

### Payment Routes — `/api/payments`

All routes require: `Authorization: Bearer <token>`

#### List Payment Attempts
```
GET /api/payments?status=success&page=1&limit=20
```
**Query Params:**
- `status` — `pending | processing | success | failed | abandoned`
- `page`, `limit`

---

#### Get Payment Attempt by ID
```
GET /api/payments/:id
```

---

#### Reconciliation Report
```
GET /api/payments/reconciliation?from=2024-01-01&to=2024-01-31
```
**Query Params:**
- `from` — Start date (ISO8601, default: 30 days ago)
- `to` — End date (ISO8601, default: today)

**Response:** Success/fail counts, total amount collected, plan portfolio summary

---

### Webhook Routes — `/api/webhooks`

#### Paystack Webhook
```
POST /api/webhooks/paystack
Headers: x-paystack-signature: <hash>
```

**Handled Events:**
- `charge.success` — Marks attempt as success, updates plan progress
- `charge.failed` — Schedules retry or marks plan as failed

**Security:**
- HMAC SHA-512 signature verification
- Idempotent — duplicate events are safely ignored
- Response sent immediately, processing is async

---

## State Machine

### Plan States
```
active → paused    (manual pause)
paused → active    (manual resume)
active → completed (all installments paid)
active → failed    (max retries exhausted)
active → cancelled (manual cancel)
failed → cancelled (manual cancel)
```

### Payment Attempt States
```
pending → processing → success
                    → failed → retry → pending (max 3 retries)
                    → failed → abandoned (after max retries)
```

---

## Retry Logic

Failed charges are retried up to **3 times** with exponential delays:
- Retry 1: 5 minutes
- Retry 2: 30 minutes
- Retry 3: 2 hours

After 3 failures, the attempt is marked `abandoned` and the plan is marked `failed`.

---

## Background Jobs

| Job | Schedule | Description |
|-----|----------|-------------|
| Charge processor | Every 5 minutes | Charges all active plans past their `nextChargeDate` |
| Retry processor | Every 10 minutes | Processes pending retries |
| Reconciliation | 2:00 AM daily | Audits payment states, cleans stale `processing` records |

---

## Security Features

- JWT authentication with expiry
- Password hashing with bcrypt (12 rounds)
- Helmet.js HTTP security headers
- Rate limiting (100 req/15min general, 10 req/15min auth)
- CORS with whitelist
- Paystack webhook HMAC signature verification
- Webhook idempotency (duplicate event detection)
- Mongoose input validation
- Request body validation with express-validator

---

## Response Format

All responses follow this structure:

```json
{
  "success": true,
  "message": "Human-readable message",
  "data": { ... },
  "meta": {
    "pagination": { "page": 1, "limit": 10, "total": 50, "pages": 5 }
  }
}
```

Error responses:
```json
{
  "success": false,
  "message": "What went wrong",
  "error": "Technical detail (dev mode only)"
}
```

---

## Project Structure

```
src/
├── config/
│   └── database.ts          # MongoDB connection
├── controllers/
│   ├── authController.ts    # Register, login, profile
│   ├── planController.ts    # CRUD + pause/resume/cancel
│   ├── webhookController.ts # Paystack webhook handler
│   └── paymentsController.ts# Attempt history + reconciliation
├── jobs/
│   └── scheduler.ts         # node-cron background jobs
├── middleware/
│   ├── auth.ts              # JWT authentication
│   ├── errorHandler.ts      # Global error handler
│   └── validate.ts          # express-validator middleware
├── models/
│   ├── User.ts              # Business account
│   ├── RepaymentPlan.ts     # Repayment schedule
│   ├── PaymentAttempt.ts    # Individual charge attempts
│   └── WebhookEvent.ts      # Webhook idempotency store
├── routes/
│   ├── auth.ts
│   ├── plans.ts
│   ├── payments.ts
│   └── webhooks.ts
├── services/
│   ├── paystackService.ts   # Paystack API wrapper
│   └── queueService.ts      # Charge queue + retry logic
├── types/
│   └── index.ts             # Shared TypeScript interfaces
├── utils/
│   ├── logger.ts            # Winston logger
│   └── apiResponse.ts       # Standard response helpers
└── server.ts                # App entry point
```
