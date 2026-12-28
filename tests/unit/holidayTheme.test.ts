import test from 'node:test';
import assert from 'node:assert/strict';

import { holidayModeFor, isHolidaySeason } from '../../src/utils/holidayTheme.ts';

test('the season runs Dec 1 through Jan 6, every year', () => {
  for (const year of [2026, 2030]) {
    assert.equal(isHolidaySeason(new Date(year, 10, 30, 23, 59)), false);
    assert.equal(isHolidaySeason(new Date(year, 11, 1, 0, 0)), true);
    assert.equal(isHolidaySeason(new Date(year, 11, 31, 23, 59)), true);
    assert.equal(isHolidaySeason(new Date(year, 0, 6, 23, 59)), true);
    assert.equal(isHolidaySeason(new Date(year, 0, 7, 0, 0)), false);
    assert.equal(isHolidaySeason(new Date(year, 6, 4)), false);
  }
});

test('marketing pages get the snow, forms and payments stay quiet, private pages never see it', () => {
  for (const path of ['/', '/about', '/services/tv-mounting', '/store', '/news']) {
    assert.equal(holidayModeFor(path), 'full', path);
  }
  for (const path of ['/contact', '/contact/', '/book', '/gift-cards', '/gift-cards/success', '/lookup-request']) {
    assert.equal(holidayModeFor(path), 'quiet', path);
  }
  for (const path of ['/admin/dashboard', '/portal/login', '/pay/1/abc', '/go/flyer', '/r/ABC']) {
    assert.equal(holidayModeFor(path), 'hidden', path);
  }
});

test('a page that only starts like a hidden one is not hidden', () => {
  assert.equal(holidayModeFor('/redeem-gift-card'), 'quiet');
  assert.equal(holidayModeFor('/reviews'), 'full');
});
