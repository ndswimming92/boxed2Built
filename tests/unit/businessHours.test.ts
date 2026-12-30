import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupBusinessHours } from '../../src/utils/businessHours.ts';

const day = (day_of_week: string, opens: string | null, closes: string | null) => ({
  day_of_week, opens, closes, is_closed: opens === null,
});

test('neighbouring days with the same hours share a line', () => {
  assert.deepEqual(
    groupBusinessHours([
      day('Monday', '08:00:00', '17:00:00'),
      day('Tuesday', '08:00:00', '17:00:00'),
      day('Wednesday', '08:00:00', '17:00:00'),
      day('Thursday', '08:00:00', '17:00:00'),
      day('Friday', '08:00:00', '17:00:00'),
      day('Saturday', '09:00:00', '17:00:00'),
      day('Sunday', null, null),
    ]),
    [
      { days: 'Mon – Fri', time: '8:00 AM – 5:00 PM' },
      { days: 'Sat', time: '9:00 AM – 5:00 PM' },
      { days: 'Sun', time: 'Closed' },
    ],
  );
});

test('a different day in the middle of the week splits the range', () => {
  assert.deepEqual(
    groupBusinessHours([
      day('Monday', '08:00', '17:00'),
      day('Tuesday', '08:00', '17:00'),
      day('Wednesday', null, null),
      day('Thursday', '08:00', '17:00'),
    ]).map((group) => group.days),
    ['Mon – Tue', 'Wed', 'Thu'],
  );
});

test('a day with no hours on file is not swept into a range', () => {
  assert.deepEqual(
    groupBusinessHours([
      day('Monday', '08:00', '17:00'),
      day('Wednesday', '08:00', '17:00'),
      day('Thursday', '08:00', '17:00'),
    ]).map((group) => group.days),
    ['Mon', 'Wed – Thu'],
  );
});

test('noon and midnight read as 12', () => {
  assert.equal(groupBusinessHours([day('Saturday', '00:00', '12:30')])[0].time, '12:00 AM – 12:30 PM');
});
