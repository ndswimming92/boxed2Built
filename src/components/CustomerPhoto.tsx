import { useEffect, useState, type ReactNode } from 'react';
import { ImageOff } from 'lucide-react';
import { getAdminPhotoUrl, getRequestPhotoUrl } from '../services/customerPhotoService';

interface CustomerPhotoProps {
  path: string;
  alt: string;
  /** Set on the public lookup page, where nobody is signed in. Left out in admin. */
  lookup?: { requestId: string; email: string; confirmationCode: string };
  linkClassName: string;
  imageClassName: string;
  /** Shown inside the link, under the photo. */
  children?: ReactNode;
}

/** A photo from private storage. Asks for a fresh link, good for an hour, each time it is shown. */
export default function CustomerPhoto({
  path,
  alt,
  lookup,
  linkClassName,
  imageClassName,
  children,
}: CustomerPhotoProps) {
  const [loaded, setLoaded] = useState<{ path: string; url: string | null } | null>(null);
  const requestId = lookup?.requestId;
  const email = lookup?.email;
  const confirmationCode = lookup?.confirmationCode;

  useEffect(() => {
    let cancelled = false;
    const link =
      requestId && email && confirmationCode
        ? getRequestPhotoUrl({ requestId, email, confirmationCode })
        : getAdminPhotoUrl(path);
    link
      .then((url) => {
        if (!cancelled) setLoaded({ path, url });
      })
      .catch((error: unknown) => {
        console.error('Could not get a link for a customer photo:', error);
        if (!cancelled) setLoaded({ path, url: null });
      });
    return () => {
      cancelled = true;
    };
  }, [path, requestId, email, confirmationCode]);

  const current = loaded?.path === path ? loaded : null;

  if (!current) {
    return (
      <span role="status" className="inline-block text-xs text-slate-500">
        Loading photo…
      </span>
    );
  }
  if (!current.url) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-600">
        <ImageOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Photo could not be loaded. Refresh the page to try again.
      </span>
    );
  }
  return (
    <a href={current.url} target="_blank" rel="noopener noreferrer" className={linkClassName}>
      <img src={current.url} alt={alt} className={imageClassName} onError={() => setLoaded({ path, url: null })} />
      {children}
    </a>
  );
}
