/*
 * Looking up the Business Profile account, and saying in plain words why Google
 * refused. Kept free of Deno and npm imports so the unit tests can load it.
 */

const ACCOUNTS_URL = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';

export interface GoogleAccount {
  name: string;
  accountName?: string;
}

export type AccountLookup =
  | { account: GoogleAccount; error: null }
  | { account: null; error: string };

interface GoogleErrorBody {
  error?: {
    message?: string;
    status?: string;
    details?: { reason?: string; metadata?: Record<string, string> }[];
  };
}

/** Turns a refused Business Profile API call into the step that fixes it. */
export function describeGoogleError(status: number, body: unknown): string {
  const error = (body as GoogleErrorBody | null)?.error;
  const details = Array.isArray(error?.details) ? error.details : [];
  const info = details.find((detail) => detail?.reason);
  const reason = info?.reason;
  const metadata = info?.metadata ?? {};
  const projectNumber = metadata.consumer?.match(/^projects\/(\d+)$/)?.[1];
  const project = projectNumber ? ` (project number ${projectNumber})` : '';

  if (reason === 'SERVICE_DISABLED') {
    const service = metadata.serviceTitle || metadata.service || 'a Business Profile API';
    return `Google says ${service} is turned off in your Google Cloud project${project}. Enable it there, wait a few minutes, then check again.`;
  }
  if (reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT') {
    return 'Business Profile permission was not granted during Google sign-in. Disconnect, connect again, and allow every permission.';
  }
  if (status === 429 && metadata.quota_limit_value === '0') {
    return `Google has not approved your Google Cloud project${project} for the Business Profile API: its quota is 0. Submit Google's "Application for Basic API Access" form, or follow up on it if you already have.`;
  }
  const said = error?.message ? `: ${error.message}` : '.';
  return `Google refused the Business Profile request (${[status, error?.status].filter(Boolean).join(' ')})${said}`;
}

export async function fetchPrimaryAccount(
  accessToken: string,
  fetcher: typeof fetch = fetch,
): Promise<AccountLookup> {
  const res = await fetcher(ACCOUNTS_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { account: null, error: describeGoogleError(res.status, body) };
  const account = (body?.accounts as GoogleAccount[] | undefined)?.[0];
  if (account) return { account, error: null };
  return {
    account: null,
    error: 'Google answered, but the Google login you connected has no Business Profile. Disconnect, then connect with the login that manages your profile.',
  };
}

export interface BusinessAddress {
  street_address: string | null;
  address_locality: string | null;
  address_region: string | null;
  postal_code: string | null;
  address_country: string | null;
}

/**
 * The address to send, or null to leave Google's alone. With no street on file
 * the rest would replace a full address on Google, or get the update refused.
 */
export function toStorefrontAddress(address: BusinessAddress | null) {
  const street = address?.street_address?.trim();
  if (!address || !street) return null;
  return {
    addressLines: [street],
    locality: address.address_locality ?? undefined,
    administrativeArea: address.address_region ?? undefined,
    postalCode: address.postal_code ?? undefined,
    regionCode: address.address_country ?? undefined,
  };
}

/** Photos and reviews are still served by the older v4 API. */
export const GOOGLE_V4_URL = 'https://mybusiness.googleapis.com/v4';

/** v4 wants "accounts/1/locations/2"; the connection stores the two halves. */
export function locationPath(connection: { account_identifier: string | null; external_resource_id: string | null } | null) {
  if (!connection?.account_identifier || !connection.external_resource_id) return null;
  return `${connection.account_identifier}/${connection.external_resource_id}`;
}

const PHOTO_MIN_EDGE = 250;
const PHOTO_MAX_EDGE = 2048;

/** The size to send a photo at, or null when it is smaller than Google accepts. */
export function googlePhotoSize(width: number, height: number) {
  if (Math.min(width, height) < PHOTO_MIN_EDGE) return null;
  const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
