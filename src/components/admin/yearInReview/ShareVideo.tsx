import { useEffect, useRef, useState } from 'react';
import { Clapperboard, Download, Share2 } from 'lucide-react';
import { canShareFile, saveFile, shareFile } from '../../../utils/saveFile';
import type { YearInReview } from '../../../utils/yearInReview';
import { makeVideo, VIDEO_HEIGHT, VIDEO_WIDTH, type MadeVideo } from '../../../utils/yearInReviewVideo';

interface ShareVideoProps {
  review: YearInReview;
  /** With privacy mode on, money cannot be put in the video at all. */
  privacyMode: boolean;
}

export default function ShareVideo({ review, privacyMode }: ShareVideoProps) {
  const [withMoney, setWithMoney] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [made, setMade] = useState<(MadeVideo & { url: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const work = useRef<AbortController | null>(null);
  const [shareable] = useState(() => canShareFile('video.mp4', 'video/mp4'));
  const filename = `boxed2built-${review.year}-year-in-review.mp4`;

  useEffect(() => () => work.current?.abort(), []);
  useEffect(() => {
    if (made) return () => URL.revokeObjectURL(made.url);
  }, [made]);

  const make = async () => {
    const controller = new AbortController();
    work.current = controller;
    setError(null);
    setMade(null);
    setProgress(0);
    try {
      const { buildVideo } = await import('./videoScenes');
      const canvas = document.createElement('canvas');
      canvas.width = VIDEO_WIDTH;
      canvas.height = VIDEO_HEIGHT;
      const scenes = await buildVideo(canvas, review, withMoney && !privacyMode);
      const video = await makeVideo({
        ...scenes,
        canvas,
        // The frame in hand when Cancel is pressed still reports in, and must not bring the bar back.
        onProgress: share => { if (!controller.signal.aborted) setProgress(share); },
        signal: controller.signal,
      });
      setMade({ ...video, url: URL.createObjectURL(video.blob) });
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error('Error making the video:', err);
      setError(err instanceof Error ? err.message : 'The video could not be made.');
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  const cancel = () => {
    work.current?.abort();
    setProgress(null);
  };

  const share = async () => {
    try {
      await shareFile(made!.blob, filename);
      setError(null);
    } catch {
      setError('Sharing did not work. Try downloading the video instead.');
    }
  };

  const percent = Math.round((progress ?? 0) * 100);
  const button = 'flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-2';
  const main = `${button} bg-brand-navy text-white hover:bg-brand-navy-dark`;
  const other = `${button} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;

  return (
    <div className={made ? 'grid items-center gap-6 sm:grid-cols-[minmax(0,260px)_1fr]' : ''}>
      {made && (
        <video src={made.url} controls playsInline aria-label={`Your ${review.year} video`} className="mx-auto aspect-[9/16] w-full max-w-[260px] rounded-xl bg-brand-navy-deep shadow-lg" />
      )}
      <div>
        <p className="text-slate-700">
          Your {review.year} story as a video, shaped for a phone. It has no sound, and customers are never named.
        </p>
        {progress === null && !privacyMode && (
          <label className="mt-4 flex w-fit items-center gap-3 font-medium text-slate-900">
            <input
              type="checkbox"
              checked={withMoney}
              onChange={event => { setWithMoney(event.target.checked); setMade(null); }}
              className="h-5 w-5 accent-brand-navy"
            />
            Include dollar amounts
          </label>
        )}
        {progress !== null ? (
          <div className="mt-4 max-w-md">
            <p className="font-medium text-slate-900">Making your video, {percent}% done. Keep this page open.</p>
            <div role="progressbar" aria-label="Making your video" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-3 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-brand-gold" style={{ width: `${percent}%` }} />
            </div>
            <button type="button" onClick={cancel} className={`${other} mt-4`}>Cancel</button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-3">
            {made ? (
              <>
                <button type="button" onClick={() => saveFile(made.blob, filename)} className={main}>
                  <Download className="h-5 w-5" aria-hidden="true" /> Download video ({Math.max(1, Math.round(made.blob.size / 1e6))} MB)
                </button>
                {shareable && (
                  <button type="button" onClick={share} className={other}>
                    <Share2 className="h-5 w-5" aria-hidden="true" /> Share
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={make} className={main}>
                <Clapperboard className="h-5 w-5" aria-hidden="true" /> Make my video
              </button>
            )}
          </div>
        )}
        {made && !made.playsEverywhere && (
          <p className="mt-3 text-sm text-slate-700">
            This browser makes a type of video that some iPhones cannot play. Chrome, Edge or Safari makes one that plays everywhere.
          </p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
