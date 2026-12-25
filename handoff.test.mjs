import test from 'node:test';
import assert from 'node:assert/strict';
import { findSlots } from './handoff.mjs';

test('shares the burden when there is no fully in-hours slot', () => {
  const [best] = findSlots({
    date: '2026-07-07', duration: 60, step: 15,
    people: [
      { name: 'Early', zone: 'UTC', hours: ['08:00', '12:00'] },
      { name: 'Late', zone: 'UTC', hours: ['12:00', '17:00'] },
    ],
  });
  assert.equal(best.utcStart, '2026-07-07T11:30:00.000Z');
  assert.equal(best.worst, 30);
  assert.equal(best.total, 60);
});

test('counts real minutes across a daylight saving jump', () => {
  const [best] = findSlots({
    date: '2026-03-08', duration: 60, step: 30,
    people: [{ name: 'East', zone: 'America/New_York', hours: ['01:30', '03:30'], days: ['Sun'] }],
  });
  assert.equal(best.utcStart, '2026-03-08T06:30:00.000Z');
  assert.equal(best.participants[0].localEnd, '2026-03-08 03:30');
  assert.equal(best.worst, 0);
});

test('uses the participant’s local weekday across midnight', () => {
  const [best] = findSlots({
    date: '2026-07-05', duration: 30,
    people: [{ name: 'Tokyo', zone: 'Asia/Tokyo', hours: ['00:30', '01:30'] }],
  });
  assert.equal(best.utcStart, '2026-07-05T15:30:00.000Z');
  assert.equal(best.participants[0].localStart, '2026-07-06 00:30');
  assert.equal(best.worst, 0);
});

test('rejects rolled-over dates and invalid time zones', () => {
  assert.throws(() => findSlots({ date: '2026-02-30' }), /valid YYYY-MM-DD/);
  assert.throws(() => findSlots({
    date: '2026-07-07',
    people: [{ name: 'A', zone: 'Planet/Mars', hours: ['08:00', '16:00'] }],
  }), /invalid time zone/);
});
