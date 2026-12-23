import test from 'node:test';
import assert from 'node:assert/strict';
import { containsAny, phonePattern } from '../../src/utils/searchFilter.ts';

test('typed text is quoted, so commas and brackets stay part of the search', () => {
  assert.equal(containsAny(['name'], 'Smith, John'), 'name.ilike."%Smith, John%"');
  assert.equal(containsAny(['name', 'phone'], '(615)'), 'name.ilike."%(615)%",phone.ilike."%(615)%"');
});

test('quotes and backslashes cannot end the quoted text early', () => {
  assert.equal(containsAny(['name'], 'a",b'), 'name.ilike."%a\\",b%"');
  assert.equal(containsAny(['name'], 'a\\'), 'name.ilike."%a\\\\%"');
});

test('a phone number matches however it was typed', () => {
  for (const typed of ['6155550111', '615-555-0111', '(615) 555-0111', '+1 615 555 0111']) {
    const pattern = new RegExp(phonePattern(typed)!);
    assert.ok(pattern.test('(615) 555-0111'), typed);
    assert.ok(pattern.test('+16155550111'), typed);
    assert.ok(!pattern.test('(615) 555-0112'), typed);
  }
  assert.ok(!new RegExp(phonePattern('615')!).test('(601) 555-0199'));
});

test('names and very short numbers are not phone searches', () => {
  assert.equal(phonePattern('Dana'), null);
  assert.equal(phonePattern('Apt 615'), null);
  assert.equal(phonePattern('61'), null);
});
