import { useState } from 'react';
import { MessageSquare, Send, Sparkles } from 'lucide-react';
import type { CustomerReview } from '../../lib/supabase';
import { draftReviewReply, sendReviewReply } from '../../services/googleBusinessSyncService';

interface GoogleReviewReplyProps {
  review: CustomerReview;
  onSent: () => void;
}

/** The owner's public reply to one Google review: what it says now, and a box to write or change it. */
export default function GoogleReviewReply({ review, onSent }: GoogleReviewReplyProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'draft' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'draft' | 'send', work: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

  const handleDraft = () => {
    if (text.trim() && !confirm('Replace what is written with a new draft?')) return;
    void run('draft', async () => setText(await draftReviewReply(review.id)));
  };

  const handleSend = () =>
    run('send', async () => {
      await sendReviewReply(review.id, text);
      setOpen(false);
      onSent();
    });

  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      {review.google_reply && !open && (
        <p className="text-sm text-slate-600 whitespace-pre-line">
          <span className="font-semibold text-slate-900">Your reply: </span>
          {review.google_reply}
        </p>
      )}
      {!open ? (
        <button
          onClick={() => { setText(review.google_reply ?? ''); setError(null); setOpen(true); }}
          className="mt-1 py-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5"
        >
          <MessageSquare className="w-4 h-4" />
          {review.google_reply ? 'Change reply' : 'Reply on Google'}
        </button>
      ) : (
        <div className="space-y-3">
          <label htmlFor={`reply-${review.id}`} className="block text-sm font-medium text-slate-700">
            Your reply to {review.author_name} (anyone can see it on Google)
          </label>
          <textarea
            id={`reply-${review.id}`}
            name="google_reply"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy !== null}
            rows={4}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
          />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSend}
              disabled={busy !== null || !text.trim()}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              {busy === 'send' ? 'Sending…' : 'Send to Google'}
            </button>
            <button
              onClick={handleDraft}
              disabled={busy !== null}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50 flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              {busy === 'draft' ? 'Writing…' : 'Draft it for me'}
            </button>
            <button
              onClick={() => setOpen(false)}
              disabled={busy !== null}
              className="px-4 py-2 text-slate-600 rounded-lg text-sm font-semibold hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
