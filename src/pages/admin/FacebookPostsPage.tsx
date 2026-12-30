import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Link as LinkIcon, RefreshCw, Send } from 'lucide-react';
import { Facebook } from '../../components/ui/BrandIcons';
import { useAuth } from '../../contexts/AuthContext';
import { draftFacebookPost, getFacebookPosts, publishFacebookPost, publishGooglePost } from '../../services/facebookPostService';
import { isGoogleBusinessConnected } from '../../services/googleBusinessSyncService';
import type { FacebookPost, FacebookPostTopic } from '../../types/facebookPost';

const TOPICS: { value: FacebookPostTopic | null; name: string }[] = [
  { value: null, name: 'Surprise me' },
  { value: 'work', name: 'Finished work' },
  { value: 'proof', name: 'Reviews and milestones' },
  { value: 'offers', name: 'Services and offers' },
  { value: 'tips', name: 'Tips and local sales' },
];

const MAX_LENGTH = 2000;
/** An older draft may say things like "this week", so it is written again. */
const STALE_DAYS = 7;

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const button =
  'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const primary = `${button} bg-emerald-700 text-white hover:bg-emerald-800`;
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

const postUrl = (postId: string) => `https://www.facebook.com/${postId}`;
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Something went wrong');

function hasEnded(post: FacebookPost): boolean {
  return Boolean(post.expires_at && new Date(post.expires_at).getTime() <= Date.now());
}

function needsNewDraft(draft: FacebookPost | null): boolean {
  if (!draft) return true;
  return hasEnded(draft) || Date.now() - new Date(draft.created_at).getTime() > STALE_DAYS * 86_400_000;
}

type Busy = 'loading' | 'writing' | 'posting' | 'google' | null;

export function FacebookPostsView({ organizationId }: { organizationId: string | null }) {
  const [draft, setDraft] = useState<FacebookPost | null>(null);
  const [message, setMessage] = useState('');
  const [topic, setTopic] = useState<FacebookPostTopic | null>(null);
  const [history, setHistory] = useState<FacebookPost[]>([]);
  const [busy, setBusy] = useState<Busy>('loading');
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState<{ postId: string | null; onGoogle: boolean } | null>(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [alsoGoogle, setAlsoGoogle] = useState(true);
  const opened = useRef<string | null>(null);

  const show = useCallback((next: FacebookPost | null) => {
    setDraft(next);
    setMessage(next?.message ?? '');
  }, []);

  const write = useCallback(
    async (wanted: FacebookPostTopic | null) => {
      setBusy('writing');
      setError(null);
      setPosted(null);
      try {
        show(await draftFacebookPost(wanted));
      } catch (cause) {
        setError(errorText(cause));
      } finally {
        setBusy(null);
      }
    },
    [show],
  );

  useEffect(() => {
    isGoogleBusinessConnected().then(setGoogleConnected, () => setGoogleConnected(false));
  }, []);

  // Opening the page is the only thing the owner should have to do to get a
  // post, so one is written straight away when none is waiting.
  useEffect(() => {
    if (!organizationId || opened.current === organizationId) return;
    opened.current = organizationId;
    void (async () => {
      try {
        const found = await getFacebookPosts(organizationId);
        setHistory(found.history);
        if (needsNewDraft(found.draft)) {
          await write(null);
        } else {
          show(found.draft);
          setBusy(null);
        }
      } catch (cause) {
        setError(errorText(cause));
        setBusy(null);
      }
    })();
  }, [organizationId, show, write]);

  if (!organizationId) return <p className="text-slate-600">Choose an organization to post for.</p>;

  const chooseTopic = (next: FacebookPostTopic | null) => {
    const edited = draft && message.trim() !== draft.message.trim();
    if (edited && !window.confirm('Replace this post? Your changes to it will be lost.')) return;
    setTopic(next);
    void write(next);
  };

  /** Returns whether it worked. The reason it didn't stays with the post in the list below. */
  const sendToGoogle = async (post: FacebookPost): Promise<boolean> => {
    let result: Partial<FacebookPost>;
    try {
      result = { google_post_url: await publishGooglePost(post), google_posted_at: new Date().toISOString(), google_post_error: null };
    } catch (cause) {
      result = { google_post_error: errorText(cause) };
    }
    setHistory((current) => current.map((item) => (item.id === post.id ? { ...item, ...result } : item)));
    return Boolean(result.google_posted_at);
  };

  const publish = async () => {
    if (!draft) return;
    setBusy('posting');
    setError(null);
    try {
      const postId = await publishFacebookPost(draft, message);
      const sent: FacebookPost = {
        ...draft,
        message: message.trim(),
        status: 'posted',
        facebook_post_id: postId,
        posted_at: new Date().toISOString(),
      };
      setHistory((current) => [sent, ...current]);
      show(null);
      setPosted({ postId, onGoogle: googleConnected && alsoGoogle ? await sendToGoogle(sent) : false });
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(null);
    }
  };

  const text = message.trim();
  const canGoToGoogle = (post: FacebookPost) =>
    googleConnected &&
    post.status === 'posted' &&
    !post.google_posted_at &&
    !hasEnded(post);

  return (
    <div className="max-w-3xl">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold text-slate-900 sm:text-3xl">
        <Facebook className="h-7 w-7 text-emerald-700" aria-hidden="true" />
        Facebook Posts
      </h1>
      <p className="mb-6 text-slate-600">
        A post from your own jobs, reviews and offers, ready for your Boxed2Built Page. Read it, change anything you
        like, then post it.
      </p>

      <div role="group" aria-label="What to post about" className="mb-4 flex flex-wrap gap-2">
        {TOPICS.map((item) => (
          <button
            key={item.name}
            type="button"
            aria-pressed={topic === item.value}
            disabled={busy !== null}
            onClick={() => chooseTopic(item.value)}
            className={`rounded-full border px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
              topic === item.value
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.name}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <div aria-live="polite">
        {(busy === 'loading' || busy === 'writing') && (
          <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            {busy === 'writing' ? 'Writing your post. This takes a few seconds.' : 'Loading…'}
          </p>
        )}
        {posted && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="flex items-center gap-2 font-semibold text-emerald-900">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              {posted.onGoogle ? "It's on your Page and your Google profile." : "It's on your Page."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {posted.postId && (
                <a href={postUrl(posted.postId)} target="_blank" rel="noopener noreferrer" className={secondary}>
                  See it on Facebook <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              <button type="button" className={secondary} disabled={busy !== null} onClick={() => void write(topic)}>
                Write the next one
              </button>
            </div>
          </div>
        )}
      </div>

      {draft && busy !== 'loading' && busy !== 'writing' && (
        <section aria-label="Your next post" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="p-4 sm:p-5">
            <p className="text-sm text-slate-600">{draft.label}</p>
            {!draft.drafted_by_claude && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Claude couldn't write this one, so it uses plain built-in wording. Edit it, or try another idea.
              </p>
            )}
            <label htmlFor="facebook-post" className="mt-3 mb-1.5 block text-sm font-medium text-slate-700">
              Post
            </label>
            <textarea
              id="facebook-post"
              value={message}
              maxLength={MAX_LENGTH}
              disabled={busy !== null}
              onChange={(event) => setMessage(event.target.value)}
              className="field-sizing-content min-h-48 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {draft.image_url ? (
            <img
              src={draft.image_url}
              alt={draft.image_alt ?? 'Photo that goes with this post'}
              className="max-h-[28rem] w-full bg-slate-100 object-contain"
            />
          ) : (
            draft.link_url && (
              <a
                href={draft.link_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 hover:underline sm:px-5"
              >
                <LinkIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 truncate">Goes out with a link to {draft.link_url.replace(/^https?:\/\//, '')}</span>
              </a>
            )
          )}

          {googleConnected && (
            <label className="flex items-center gap-2 border-t border-slate-200 px-4 py-3 text-sm font-medium text-slate-900 sm:px-5">
              <input
                type="checkbox"
                name="also_google"
                checked={alsoGoogle}
                disabled={busy !== null}
                onChange={(event) => setAlsoGoogle(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Also post to your Google profile
            </label>
          )}

          <div className="flex flex-col gap-2 border-t border-slate-200 p-4 sm:flex-row sm:p-5">
            <button type="button" className={primary} disabled={busy !== null || !text} onClick={() => void publish()}>
              <Send className="h-4 w-4" aria-hidden="true" />
              {busy === 'posting' ? 'Posting…' : googleConnected && alsoGoogle ? 'Post to Facebook and Google' : 'Post to Facebook'}
            </button>
            <button type="button" className={secondary} disabled={busy !== null} onClick={() => chooseTopic(topic)}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Another idea
            </button>
          </div>
        </section>
      )}

      {!draft && !posted && busy === null && (
        <button type="button" className={primary} onClick={() => void write(topic)}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Write a post
        </button>
      )}

      {history.length > 0 && (
        <section aria-label="Recent posts" className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Recent posts</h2>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {history.map((post) => (
              <li key={post.id} className="p-4">
                <p className="line-clamp-2 text-slate-900">{post.message}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
                  {post.status === 'posting' ? (
                    <span className="text-amber-800">
                      Posting did not finish. Check your Page before posting this again.
                    </span>
                  ) : (
                    post.posted_at && dateFormat.format(new Date(post.posted_at))
                  )}
                  {post.facebook_post_id && (
                    <a
                      href={postUrl(post.facebook_post_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-emerald-800 underline"
                    >
                      View <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {post.google_posted_at &&
                    (post.google_post_url ? (
                      <a
                        href={post.google_post_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-emerald-800 underline"
                      >
                        View on Google <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : (
                      <span>On Google</span>
                    ))}
                  {canGoToGoogle(post) && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => {
                        setBusy('google');
                        void sendToGoogle(post).finally(() => setBusy(null));
                      }}
                      className="py-1 font-medium text-emerald-800 underline disabled:opacity-50"
                    >
                      Post to Google
                    </button>
                  )}
                </p>
                {post.google_post_error && !post.google_posted_at && (
                  <p className="mt-1 text-sm text-red-700">Not on Google: {post.google_post_error}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function FacebookPostsPage() {
  const { currentOrganization } = useAuth();
  return <FacebookPostsView organizationId={currentOrganization?.id ?? null} />;
}
