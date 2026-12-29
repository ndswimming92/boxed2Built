import test from 'node:test';
import assert from 'node:assert/strict';
import { describeGoogleError, fetchPrimaryAccount, googlePhotoSize, locationPath, toStorefrontAddress } from '../../supabase/functions/_shared/googleBusiness.ts';

const refusal = (status: string, reason: string, metadata: Record<string, string>) => ({
  error: { status, message: 'raw message', details: [{ reason, metadata }] },
});
const answer = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

test('a disabled API names the API and the project', () => {
  const msg = describeGoogleError(403, refusal('PERMISSION_DENIED', 'SERVICE_DISABLED', {
    service: 'mybusinessaccountmanagement.googleapis.com', consumer: 'projects/123',
  }));
  assert.match(msg, /mybusinessaccountmanagement\.googleapis\.com is turned off/);
  assert.match(msg, /project number 123/);
});

test('only a zero quota is reported as missing approval', () => {
  const quota = (value: string) =>
    describeGoogleError(429, refusal('RESOURCE_EXHAUSTED', 'RATE_LIMIT_EXCEEDED', { quota_limit_value: value, consumer: 'projects/123' }));
  assert.match(quota('0'), /has not approved.*project number 123/);
  assert.doesNotMatch(quota('300'), /approved/);
  assert.match(quota('300'), /429 RESOURCE_EXHAUSTED.*raw message/);
});

test('missing permission says to reconnect', () => {
  assert.match(describeGoogleError(403, refusal('PERMISSION_DENIED', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT', {})), /connect again/);
});

test('an unreadable refusal still gives the status', () => {
  for (const body of [{}, null, { error: 'text' }]) assert.match(describeGoogleError(502, body), /\(502\)\.$/);
});

test('the lookup separates a refusal, an empty login and a found account', async () => {
  assert.match((await fetchPrimaryAccount('t', answer(502, {}))).error!, /502/);
  assert.match((await fetchPrimaryAccount('t', answer(200, {}))).error!, /has no Business Profile/);
  const account = { name: 'accounts/1', accountName: 'Boxed2Built' };
  assert.deepEqual(await fetchPrimaryAccount('t', answer(200, { accounts: [account] })), { account, error: null });
});

test('an address without a street is never sent', () => {
  const town = { address_locality: 'Spring Hill', address_region: 'TN', postal_code: '37174', address_country: 'US' };
  for (const street_address of ['', '  ', null]) assert.equal(toStorefrontAddress({ street_address, ...town }), null);
  assert.equal(toStorefrontAddress(null), null);
  assert.deepEqual(toStorefrontAddress({ street_address: '1 Main St', ...town }), {
    addressLines: ['1 Main St'], locality: 'Spring Hill', administrativeArea: 'TN', postalCode: '37174', regionCode: 'US',
  });
});

test('photos are shrunk to fit and tiny ones refused', () => {
  assert.deepEqual(googlePhotoSize(4096, 3072), { width: 2048, height: 1536 });
  assert.deepEqual(googlePhotoSize(800, 600), { width: 800, height: 600 });
  assert.equal(googlePhotoSize(1920, 224), null);
});

test('a half-finished connection has no location', () => {
  assert.equal(locationPath({ account_identifier: 'accounts/1', external_resource_id: 'locations/2' }), 'accounts/1/locations/2');
  assert.equal(locationPath({ account_identifier: 'accounts/1', external_resource_id: null }), null);
  assert.equal(locationPath(null), null);
});
