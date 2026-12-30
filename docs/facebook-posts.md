# Facebook Posts

**Admin > Marketing & Engagement > Facebook Posts** (`/admin/facebook-posts`) keeps
a post ready for the Boxed2Built Page. Open it, read the post, change anything you
like, and click **Post to Facebook**.

- A post is written when you open the page and none is waiting. One that is more
  than seven days old, or whose offer has ended, is written again.
- The topic buttons and **Another idea** write a different one. What you passed on
  goes to the back of the line.
- Nothing is ever posted without a click, and what is in the box is what goes out.

**Also post to your Google profile** puts the same post on Google once Facebook has
taken it. Google gets the text without hashtags or bare links, a "Learn more" button
for the link, and a JPEG copy of the photo. A coupon with an end date goes up as a
Google offer with its code and dates. If Google refuses, the reason is under **Recent
posts** with a **Post to Google** button to try again. That button also works for
earlier posts whose offer has not ended.

It posts to the **business Page**, using the connection under Admin > Connections.
Facebook does not let any app post to a personal profile.

## What it can post about

| Button | Ideas |
| --- | --- |
| Finished work | Gallery photos marked for social in Completed Work or Before and After, and a round-up when two or more jobs were finished in the last 60 days |
| Reviews and milestones | Active five-star reviews with something written in them, hours saved, jobs finished |
| Services and offers | Services with their starting price, live coupons ticked **Promote** or **Show on home page**, gift cards, referrals, the sales email, store products, and online booking while it is switched on |
| Tips and local sales | Assembly tips (some only in season) and approved furniture sales that are still running and not yet on the Page |

**Surprise me** uses the topic that has waited longest. Within a topic, anything
never posted goes first, then whatever was posted longest ago. Posting from here
also marks the photo, coupon or sale as posted on its own page.

## What it never uses

Customer names, addresses, prices paid, job-completion photos and private coupon
codes are not read at all. Reviews are quoted without the reviewer's name, but read
the wording in case a review names someone.

## Checks on the writing

Claude gets only the facts for that idea. A draft is rejected if it has a dollar
amount, percentage or link that is not in those facts, or a review quote that is not
word for word. It gets one more try, then plain built-in wording is used and the page
says so. Other mistakes are still possible, so read each post.

## Pieces

| Piece | Where |
| --- | --- |
| Ideas, choosing, writing, checks, and the tips | `supabase/functions/_shared/facebookPost.ts` (tests in `tests/unit/facebookPost.test.ts`) |
| Writes the waiting draft | `supabase/functions/draft-facebook-post` |
| Posts it | `supabase/functions/publish-facebook-post` |
| Posts it to Google | `supabase/functions/publish-google-post`, wording in `_shared/googlePost.ts` |
| Table and one-draft rule | `supabase/migrations/20261228210000_create_facebook_posts.sql` |
| Page | `src/pages/admin/FacebookPostsPage.tsx` (tests in `tests/facebook-posts.spec.ts`) |

Apply the migration by hand. The functions deploy on merge. They use the
`Claude_Facebook_Posts` secret if there is one, otherwise the key the coupon and
gallery writers already use.
