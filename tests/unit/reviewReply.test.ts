import test from 'node:test';
import assert from 'node:assert/strict';
import { draftReply, replyProblem, replyPrompt } from '../../supabase/functions/_shared/reviewReply.ts';

const review = { author_name: 'Cathy H.', review_body: 'Great work!', rating_value: 5 };
const answering = (body: object, status = 200) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

test('an empty or oversized reply is stopped before Google', () => {
  assert.match(replyProblem('  ')!, /Write a reply/);
  assert.match(replyProblem(undefined)!, /Write a reply/);
  assert.match(replyProblem('😀'.repeat(1025))!, /too long/);
  assert.equal(replyProblem('Thank you!'), null);
});

test('the prompt says when there is no name or no words', () => {
  assert.match(replyPrompt(review), /Cathy H\./);
  const bare = replyPrompt({ author_name: 'Google user', review_body: '', rating_value: 4 });
  assert.match(bare, /no name given/);
  assert.match(bare, /stars only/);
});

test('a finished draft comes back, anything else is an error', async () => {
  const content = [{ type: 'thinking' }, { type: 'text', text: ' Thanks, Cathy. ' }];
  assert.deepEqual(await draftReply(review, 'k', answering({ stop_reason: 'end_turn', content })), { draft: 'Thanks, Cathy.' });
  assert.ok('error' in await draftReply(review, 'k', answering({ stop_reason: 'max_tokens', content })));
  assert.ok('error' in await draftReply(review, 'k', answering({ stop_reason: 'end_turn', content: [] })));
  assert.deepEqual(await draftReply(review, 'k', answering({ error: { message: 'Overloaded' } }, 529)), { error: 'Overloaded' });
});
