import React, { useId, useRef, useState } from 'react';
import { Bell, CheckCircle, X } from 'lucide-react';
import { subscribeToSales } from '../../services/salesSubscriptionService';
import { trackEvent } from '../../utils/analytics';

/**
 * "Email me the new sales" sign-up. On the page it is one small button; the
 * form opens in a dialog, so it costs no room above the sales until a visitor
 * asks for it. Name and email are all that is asked for. The `website` input is
 * a honeypot: positioned off screen and skipped by keyboards and screen
 * readers, so only bots fill it.
 */
const SalesSubscribeButton: React.FC = () => {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status === 'sending') return;
    setError(null);
    setStatus('sending');
    try {
      await subscribeToSales({ name, email, website });
      setStatus('done');
      trackEvent('form_submit', 'sales_subscribe', { event_category: 'engagement', event_label: 'sales_email' });
    } catch (submitError) {
      setStatus('idle');
      setError(submitError instanceof Error ? submitError.message : 'Something went wrong. Please try again.');
    }
  };

  const openDialog = () => {
    dialogRef.current?.showModal();
    // showModal focuses the first control, the Close button; start in Name instead.
    nameRef.current?.focus();
    trackEvent('click', 'sales_subscribe_open', { event_category: 'engagement', event_label: 'sales_email' });
  };
  const closeDialog = () => dialogRef.current?.close();

  const success = (
      <div role="status" className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-5">
        <CheckCircle className="mt-0.5 h-6 w-6 flex-none text-emerald-700" aria-hidden="true" />
        <div>
          <p className="font-semibold text-emerald-900">You're subscribed!</p>
          <p className="mt-1 text-sm text-emerald-900">
            We sent a welcome email to {email.trim()}. From now on you'll get the new sales each morning.
            Every email has an unsubscribe link.
          </p>
        </div>
      </div>
  );

  const form = (
    <form onSubmit={handleSubmit} aria-labelledby={`${id}-heading`}>
      <p className="pr-8 text-sm text-gray-600">
        One email each morning with the sales we added, only on days there is something new. Unsubscribe any time.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium text-gray-700">
            Name
          </label>
          <input
            ref={nameRef}
            id={`${id}-name`}
            type="text"
            name="name"
            autoComplete="name"
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-medium text-gray-700">
            Email
          </label>
          <input
            id={`${id}-email`}
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor={`${id}-website`}>Website</label>
        <input
          id={`${id}-website`}
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          disabled={status === 'sending'}
          className="rounded-lg bg-brand-navy px-6 py-2.5 font-semibold text-white transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {status === 'sending' ? 'Subscribing...' : 'Subscribe'}
        </button>
        <p className="text-xs text-gray-500">
          We only use your name and email for this list. See our{' '}
          <a href="/privacy-policy" className="underline hover:text-gray-700">
            privacy policy
          </a>
          .
        </p>
      </div>
    </form>
  );

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-4 py-2 text-[15px] font-semibold text-brand-navy shadow-sm transition-colors hover:border-brand-navy hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        <Bell className="h-4 w-4 text-brand-gold" aria-hidden="true" />
        Email me new sales
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-heading`}
        onClick={(event) => {
          // A click on the backdrop lands on the dialog itself; close on it.
          if (event.target === event.currentTarget) closeDialog();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl bg-white p-0 text-left shadow-xl backdrop:bg-gray-900/50"
      >
        <div className="relative p-5 sm:p-6">
          <button
            type="button"
            onClick={closeDialog}
            aria-label="Close"
            className="absolute right-3 top-3 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <h2 id={`${id}-heading`} className="mb-2 flex items-center gap-2 pr-8 text-xl font-bold text-brand-navy">
            <Bell className="h-5 w-5 flex-none text-brand-gold" aria-hidden="true" />
            Get new furniture sales by email
          </h2>
          {status === 'done' ? (
            <>
              {success}
              <button
                type="button"
                onClick={closeDialog}
                className="mt-4 rounded-lg bg-brand-navy px-6 py-2.5 font-semibold text-white transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                Done
              </button>
            </>
          ) : (
            form
          )}
        </div>
      </dialog>
    </>
  );
};

export default SalesSubscribeButton;
