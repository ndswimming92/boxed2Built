import test from 'node:test';
import assert from 'node:assert/strict';
import { describeGoogleError, fetchPrimaryAccount } from '../../supabase/functions/_shared/googleBusiness.ts';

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
