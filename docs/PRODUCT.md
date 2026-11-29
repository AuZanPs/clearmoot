# Product

**Clearmoot** handles sign-ups, payments, check-in and an automatic public
money report for community events: meetups, workshops, trips and gatherings.
Tagline: _Community events, with the money in the clear._

## The loop

1. The organizer creates a community, then an event with a price, a quota, an
   optional deposit and a budget.
2. They share one link. Participants sign up with a name and a WhatsApp
   number and pay: free, manual transfer with a proof upload, or QRIS,
   e-wallets, virtual accounts and cards through the community's own Midtrans
   account.
3. Each sign-up gets a ticket code and QR. A full event takes a waitlist.
4. On the day, the committee checks people in by code.
5. They log every expense with a receipt photo and any other income
   (sponsors, donations, the community treasury).
6. Clearmoot builds the report from those rows: income, gateway fees,
   expenses, surplus or deficit, the amount per participant, and budget
   against actual. The organizer publishes it at `/e/{slug}/report`.

## Plans

|                           | Free            | Community                            | Pro                                     |
| ------------------------- | --------------- | ------------------------------------ | --------------------------------------- |
| Price                     | Rp0             | Rp59,000 a month or Rp590,000 a year | Rp149,000 a month or Rp1,490,000 a year |
| Open events               | 1               | Unlimited                            | Unlimited                               |
| Participants per event    | 30              | 300                                  | Unlimited                               |
| Payments                  | Manual transfer | + Midtrans, deposits                 | + Midtrans, deposits                    |
| CSV export                |                 | Yes                                  | Yes                                     |
| Extra admins              |                 | 1                                    | 5                                       |
| Clearmoot label on report | Yes             | Yes                                  | No                                      |

Clearmoot takes nothing per ticket. A lapsed plan falls back to Free; nothing
is deleted.

## Design

Same language as Bukulist: black and white surfaces, ink actions, Inter for
the interface, Libre Caslon for the wordmark and display lines, IBM Plex Mono
for paper artifacts (the report and the ticket). One warm accent colour,
amber `--lamp`, for the mark and the hero highlight only. Green and red only
for money states.
