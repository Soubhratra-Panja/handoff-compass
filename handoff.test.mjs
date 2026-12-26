import test from 'node:test';
import assert from 'node:assert/strict';
import { findSlots, planRotation } from './handoff.mjs';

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

test('alternates early and late teams even when the single-day limit is one', () => {
  const weeks = planRotation({
    date: '2026-07-07', duration: 60, step: 60, limit: 1,
    people: [
      { name: 'Sam', zone: 'UTC', hours: ['08:00', '09:00'] },
      { name: 'Sam', zone: 'UTC', hours: ['15:00', '16:00'] },
    ],
  }, 4);
  assert.deepEqual(weeks.map(slot => slot.utcStart.slice(11, 16)), ['08:00', '15:00', '08:00', '15:00']);
  assert.deepEqual(weeks[3].participants.map(p => p.cumulativeMinutes), [120, 120]);
});

test('weekly scheduling recalculates local hours after a daylight saving transition', () => {
  const config = {
    date: '2026-03-02', duration: 60,
    people: [{ name: 'East', zone: 'America/New_York', hours: ['09:00', '10:00'] }],
  };
  assert.deepEqual(planRotation(config, 2).map(s => s.utcStart.slice(11, 16)), ['14:00', '13:00']);
  assert.throws(() => planRotation(config, 27), /weeks/);
});

test('timeline draws availability across the UTC date boundary without changing scores', () => {
  const config = {
    date: '2026-07-07', duration: 30,
    people: [{name: 'Night', zone: 'Asia/Tokyo', hours: ['08:00','17:00']}],
  };
  const bands = [];
  assert.deepEqual(findSlots(config, bands), findSlots(config));
  assert.deepEqual(bands, [[[0, 480], [1380, 1440]]]);
});
