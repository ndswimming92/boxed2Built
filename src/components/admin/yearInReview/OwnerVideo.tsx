import { useMemo, useState } from 'react';
import type { YearInReview } from '../../../utils/yearInReview';
import ShareVideo from './ShareVideo';
import type { VideoKind } from './videoScenes';

interface OwnerVideoProps {
  review: YearInReview;
  /** With privacy mode on, money cannot be put in the video at all. */
  privacyMode: boolean;
}

/** The story as a video, for the owner and people close to them. */
export default function OwnerVideo({ review, privacyMode }: OwnerVideoProps) {
  const [asked, setAsked] = useState(false);
  const withMoney = asked && !privacyMode;
  const kind = useMemo<VideoKind>(() => ({ audience: 'owner', withMoney }), [withMoney]);
  return (
    <ShareVideo
      review={review}
      kind={kind}
      title={`Your ${review.year} video`}
      about={`Your ${review.year} story as a video, shaped for a phone. It has no sound, and customers are never named.`}
      makeLabel="Make my video"
      filename={`boxed2built-${review.year}-year-in-review.mp4`}
    >
      {!privacyMode && (
        <label className="mt-4 flex w-fit items-center gap-3 font-medium text-slate-900">
          <input type="checkbox" checked={asked} onChange={event => setAsked(event.target.checked)} className="h-5 w-5 accent-brand-navy" />
          Include dollar amounts
        </label>
      )}
    </ShareVideo>
  );
}
