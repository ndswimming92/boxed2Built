# Year in Review

**Admin > Year in Review** (`/admin/year-in-review`, under Core Operations) shows
how a year went next to the year before it. Nothing on it is public.

It has two halves:

1. **The story.** "Play your 2026" opens full-screen slides that move on by
   themselves. Tap the right side to skip ahead and the left side to go back.
   Slides with nothing to say (no reviews, no hours logged) are left out.
2. **The recap.** The same numbers on one page, with month-by-month charts and a
   picture to download.

It opens on the newest year with completed jobs. In January it opens on the year
that just ended. Every year with completed jobs has its own button.

## Where the numbers come from

| Number | Source |
|---|---|
| Jobs, money, hours | Jobs with a completion date, the same rule the Dashboard and Analytics use. Test and deleted jobs are left out. |
| Earned per paid hour | Money earned divided by the hours on paid jobs. Free jobs keep their hours in "Hours given back" only. |
| Repeat customer jobs | Jobs marked as a repeat customer |
| Services | "Furniture Assembly + Wall Mounting" counts once for each |
| Five-star reviews | Active reviews, by the date they were published |
| What you kept | Money earned minus Burn Rate subscriptions |

### Subscription costs

Burn Rate stores each subscription's next due date but not when it started, so
past charges are worked out by stepping back from that date:

- Charges count from the first completed job on, and never past today.
- A cancelled subscription stops on the day it was switched off.
- Every charge uses today's price.

Contractor pay, job materials and the expenses list are not subtracted.

## Comparing a short first year

The first job was partway through 2025, so full-year growth overstates how 2026
went. When the earlier year is a short one, or the current year is not over,
the page adds a second comparison covering the same dates in both years.

## The picture

A 1080 x 1350 PNG drawn in the browser, with the white-and-gold logo. It carries jobs, hours, cities and
five-star reviews, and never money or a customer's name.

## Privacy mode

Hides every dollar amount and the top customer's name, in the story and the
recap. The picture has neither to begin with.

## Code

- `src/utils/yearInReview.ts`: all the maths, tested in `tests/unit/yearInReview.test.ts`
- `src/services/billingSchedule.ts`: billing dates, shared with Burn Rate
- `src/components/admin/yearInReview/slides.tsx`: the slides, in order
- `src/utils/yearInReviewImage.ts`: the picture
