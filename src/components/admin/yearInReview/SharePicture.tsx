import { useEffect, useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import type { YearInReview } from '../../../utils/yearInReview';
import { drawShareImage, loadShareAssets, shareFacts } from '../../../utils/yearInReviewImage';

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The picture could not be saved'))), 'image/png'),
  );

/** Phones can hand a file straight to Instagram or Facebook; most computers cannot. */
function canShareFiles(): boolean {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([], 'test.png', { type: 'image/png' })] }));
  } catch {
    return false;
  }
}

export default function SharePicture({ review }: { review: YearInReview }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<YearInReview | null>(null);
  // Until this year is on the canvas, saving it would give a blank or last year's picture.
  const ready = drawn === review;
  const [shareable] = useState(canShareFiles);
  const filename = `boxed2built-${review.year}-year-in-review.png`;

  useEffect(() => {
    let current = true;
    loadShareAssets()
      .then(logo => {
        // The year may have been switched while the logo was loading.
        if (!current || !canvasRef.current) return;
        drawShareImage(canvasRef.current, review, logo);
        setDrawn(review);
        setError(null);
      })
      .catch(err => {
        console.error('Error drawing the share picture:', err);
        if (current) setError('The picture could not be drawn. Reload the page to try again.');
      });
    return () => { current = false; };
  }, [review]);

  const download = async () => {
    try {
      const url = URL.createObjectURL(await toBlob(canvasRef.current!));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      // Safari reads the link after the click returns, so let it finish first.
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The picture could not be saved');
    }
  };

  const share = async () => {
    try {
      const file = new File([await toBlob(canvasRef.current!)], filename, { type: 'image/png' });
      await navigator.share({ files: [file] });
      setError(null);
    } catch (err) {
      // Backing out of the share sheet is not a problem worth reporting.
      if (err instanceof Error && err.name === 'AbortError') return;
      setError('Sharing did not work. Try downloading the picture instead.');
    }
  };

  const facts = shareFacts(review).map(fact => `${fact.value} ${fact.label}`).join(', ');
  const button = 'flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,260px)_1fr]">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Picture to share: our ${review.year}, unboxed. ${facts}.`}
        className="mx-auto aspect-[4/5] w-full max-w-[260px] rounded-xl shadow-lg"
      />
      <div>
        <p className="text-slate-700">
          Sized for Instagram and Facebook. It shows no dollar amounts and no customer names, so it is safe to post.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={download} disabled={!ready} className={`${button} bg-brand-navy text-white hover:bg-brand-navy-dark`}>
            <Download className="h-5 w-5" aria-hidden="true" /> Download picture
          </button>
          {shareable && (
            <button type="button" onClick={share} disabled={!ready} className={`${button} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
              <Share2 className="h-5 w-5" aria-hidden="true" /> Share
            </button>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
