import { useMemo, useState } from 'react';
import type { YearInReviewData } from '../../../services/yearInReviewService';
import { formatPhoneForDisplay } from '../../../utils/phoneFormatting';
import type { YearInReview } from '../../../utils/yearInReview';
import { MAX_QUOTES } from '../../../utils/yearInReviewQuotes';
import ShareVideo from './ShareVideo';
import type { VideoKind } from './videoScenes';

/** The video made for customers. It goes out in public, so the owner picks what is quoted. */
export default function ThankYouVideo({ review, contact }: { review: YearInReview; contact: YearInReviewData['contact'] }) {
  const { quotes } = review.current;
  const [chosen, setChosen] = useState(() => quotes.slice(0, MAX_QUOTES).map(quote => quote.id));

  const kind = useMemo<VideoKind>(() => ({
    audience: 'customers',
    quotes: quotes.filter(quote => chosen.includes(quote.id)),
    website: (contact.website ?? '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
    phone: contact.phone ? formatPhoneForDisplay(contact.phone) : '',
  }), [quotes, chosen, contact]);

  return (
    <ShareVideo
      review={review}
      kind={kind}
      title={`Thank you for ${review.year} video`}
      about="Made for Facebook, Instagram and texting to customers. It thanks them, shares what they said and ends on how to reach you. It shows no dollar amounts and has no sound."
      makeLabel="Make the thank-you video"
      filename={`boxed2built-thank-you-${review.year}.mp4`}
    >
      {quotes.length > 0 && (
        <fieldset className="mt-4">
          <legend className="font-medium text-slate-900">Reviews to quote, up to {MAX_QUOTES}</legend>
          <p className="text-sm text-slate-600">Names are left off. This is the exact wording that will show.</p>
          <div className="mt-3 space-y-2">
            {quotes.map(quote => {
              const on = chosen.includes(quote.id);
              return (
                <label key={quote.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 has-checked:border-brand-navy has-checked:bg-slate-50 has-disabled:opacity-60">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!on && chosen.length >= MAX_QUOTES}
                    onChange={() => setChosen(ids => (on ? ids.filter(id => id !== quote.id) : [...ids, quote.id]))}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-brand-navy"
                  />
                  <span className="text-slate-800">“{quote.short}”</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </ShareVideo>
  );
}
