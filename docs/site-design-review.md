# Site Design Review

An admin-only page at **Admin > Site Design Review** (`/admin/site-review`,
under Marketing & Engagement) with a weekly score out of 100 for how the
public website looks, separate phone and desktop scores, why it got that
score, page-by-page scores, and suggested changes that can be approved from
the page.

## How the page gets filled

A Claude scheduled task ("Boxed2Built site design review") runs every Monday
morning (5:41am Central). Each run:

1. **Follows up on earlier changes.** For each suggestion in a pull request,
   it checks the pull request: merged → **Done**; closed without merging →
   back to **Suggested** with a note.
2. **Makes approved changes** (also checked hourly, see below). For each suggestion approved on the page (and
   the owner's note on how to do it), it makes the change on its own branch
   (`site-review/<key>`), runs the typecheck and the build, and opens a
   **draft** pull request. The suggestion moves to **Ready to merge** with the
   link.
3. **Reviews the site.** Screenshots every core public page at phone
   (390×844) and desktop (1440×900) size, from the live site when it can be
   reached, otherwise from a build of the latest code (then sections that load
   data may be empty, and the review says so). It scores each page and the
   fixed rubric below, and saves the review, page scores and new suggestions.

## Approved changes are made within the hour

A second scheduled task ("Boxed2Built site design changes (hourly)") runs on
the hour from 7am to 10pm Central. It checks for approved suggestions and
stops right away if there are none; otherwise it makes each one as a draft
pull request exactly as step 2 above. Following up on merged or closed pull
requests stays with the Monday run.

## Why draft pull requests

`.github/workflows/auto-merge.yml` merges every non-draft pull request once
checks pass. Design changes are opened as drafts so nothing goes live until
the owner looks at it. To ship one: open the link, check the preview or the
diff, click **Ready for review** (auto-merge then merges it once checks pass)
or merge it directly. Close it to reject it.

## The rubric

Each part is scored 0–10; the overall score is the weighted sum × 10.

| Part | Weight |
| --- | --- |
| First impression | 15 |
| Layout & spacing | 15 |
| Typography | 10 |
| Color & contrast | 10 |
| Photos & imagery | 10 |
| Calls to action | 15 |
| Consistency across pages | 10 |
| Phone experience | 15 |

The phone and desktop scores are the average of the page scores on each.
The run compares against the previous review and only moves a part's score
when something visibly changed, and says why in "Since last week".

## Pieces

| Piece | Where |
| --- | --- |
| Tables, RLS, trigger | `supabase/migrations/20261214035525_create_site_design_review.sql` |
| Admin page | `src/pages/admin/SiteReviewPage.tsx` |
| Queries and updates | `src/services/siteReviewService.ts` |
| Grades, sorting, link checks | `src/utils/siteReview.ts` |
| Types | `src/types/siteReview.ts` |
| Tests | `tests/unit/siteReview.test.ts`, `tests/site-review.spec.ts` (harness in `tests/harness/site-review.tsx`) |

## Things that are deliberate

- **The browser can only approve, dismiss or undo.** It is granted `SELECT` on
  all three tables and `UPDATE` on `status` and `owner_note` of a suggestion.
  A trigger refuses any browser change to a suggestion already in a pull
  request or done, and any status other than suggested, approved or dismissed.
- **Suggestions are never duplicated.** Each has a stable `key`; the weekly
  run skips keys already saved in any status, so a dismissed idea is never
  suggested again.
- **Scores are judgments, not measurements.** They come from screenshots
  against the same rubric each week. Use the trend, not a single number.
