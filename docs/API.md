# API

Every route is under `/api` on one Cloudflare Worker, which also serves the
built web app. Request and response shapes live in `packages/shared`
(`schemas.ts` for inputs, `types.ts` for responses). Amounts are whole rupiah;
times are epoch milliseconds. Errors are `{ error, message?, issues? }`.

## Organizer (session cookie required)

| Method | Path                              | Body                     | Returns                               |
| ------ | --------------------------------- | ------------------------ | ------------------------------------- |
| GET    | `/api/me`                         |                          | `Me`                                  |
| POST   | `/api/communities`                | `communityInput`         | `CommunitySummary`                    |
| PATCH  | `/api/community`                  | `communitySettingsInput` | `CommunitySummary`                    |
| GET    | `/api/events`                     |                          | `EventSummary[]`                      |
| POST   | `/api/events`                     | `eventInput`             | `EventDetail`                         |
| GET    | `/api/events/:id`                 |                          | `EventDetail`                         |
| PUT    | `/api/events/:id`                 | `eventInput`             | `EventDetail`                         |
| POST   | `/api/events/:id/status`          | `{ status }`             | `EventDetail`                         |
| DELETE | `/api/events/:id`                 |                          | `{ ok }` (only without paid sign-ups) |
| GET    | `/api/events/:id/registrations`   |                          | `RegistrationRow[]`                   |
| POST   | `/api/events/:id/registrations`   | `registerInput`          | `RegistrationRow` (walk-in)           |
| POST   | `/api/events/:id/checkin`         | `{ code }`               | `RegistrationRow`                     |
| POST   | `/api/registrations/:id/payments` | `manualPaymentInput`     | `RegistrationRow` (cash)              |
| POST   | `/api/registrations/:id/cancel`   |                          | `RegistrationRow`                     |
| POST   | `/api/registrations/:id/promote`  |                          | `RegistrationRow`                     |
| POST   | `/api/registrations/:id/checkin`  | `{ undo?: boolean }`     | `RegistrationRow`                     |
| POST   | `/api/payments/:id/approve`       |                          | `RegistrationRow`                     |
| POST   | `/api/payments/:id/reject`        |                          | `RegistrationRow`                     |
| GET    | `/api/events/:id/expenses`        |                          | `ExpenseRow[]`                        |
| POST   | `/api/events/:id/expenses`        | `expenseInput`           | `ExpenseRow`                          |
| DELETE | `/api/expenses/:id`               |                          | `{ ok }`                              |
| POST   | `/api/expenses/:id/receipt`       | multipart `file`         | `ExpenseRow`                          |
| GET    | `/api/events/:id/incomes`         |                          | `IncomeRow[]`                         |
| POST   | `/api/events/:id/incomes`         | `incomeInput`            | `IncomeRow`                           |
| DELETE | `/api/incomes/:id`                |                          | `{ ok }`                              |
| GET    | `/api/events/:id/report`          |                          | `EventReport`                         |
| POST   | `/api/events/:id/report`          | `reportPublishInput`     | `EventReport`                         |
| GET    | `/api/events/:id/export.csv`      |                          | CSV (Community and Pro)               |
| GET    | `/api/billing`                    |                          | `BillingState`                        |
| POST   | `/api/billing/checkout`           | `checkoutInput`          | `{ redirectUrl }`                     |

## Public

| Method | Path                                | Body                          | Returns                                                   |
| ------ | ----------------------------------- | ----------------------------- | --------------------------------------------------------- |
| GET    | `/api/public/communities/:slug`     |                               | `{ community, events: PublicEvent[] }`                    |
| GET    | `/api/public/events/:slug`          |                               | `PublicEvent`                                             |
| POST   | `/api/public/events/:slug/register` | `registerInput`               | `RegisterResult`                                          |
| GET    | `/api/public/tickets/:code`         |                               | `Ticket`                                                  |
| POST   | `/api/public/tickets/:code/pay`     |                               | `{ redirectUrl }`                                         |
| POST   | `/api/public/tickets/:code/proof`   | multipart `file`, `amountIdr` | `Ticket`                                                  |
| GET    | `/api/public/events/:slug/report`   |                               | `EventReport` (published only)                            |
| GET    | `/api/files/proof/:paymentId`       |                               | image (organizer only)                                    |
| GET    | `/api/files/receipt/:expenseId`     |                               | image (organizer, or public once the report is published) |
| POST   | `/api/payments/midtrans/notify`     | Midtrans notification         | `{ ok }`                                                  |

Auth is Better Auth under `/api/auth/*` (email and password).

## Added in the polish pass

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/api/community/members` | | `MemberRow[]` |
| POST | `/api/community/members` | `memberInviteInput` | `MemberRow` (owner only; the person must already have a Clearmoot account and no community; Community allows 1 admin, Pro 5) |
| DELETE | `/api/community/members/:userId` | | `{ ok }` (owner only; cannot remove the owner) |
| POST | `/api/events/:id/duplicate` | | `EventDetail` (a draft copy with its budget, slug `{slug}-2`, `-3`, …) |

Public sign-up, payment, and proof uploads are rate limited per IP and per
ticket; over the limit the API answers 429 `{ error: 'rate_limited', message }`.
Organizer writes from another origin are refused with 403 `{ error: 'bad_origin' }`.
