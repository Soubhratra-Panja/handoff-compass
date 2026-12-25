import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MINUTE = 60_000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function utcDate(value) {
  const time = Date.parse(value + 'T00:00:00Z');
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error('date must be a valid YYYY-MM-DD UTC date');
  }
  return time;
}

function clock(value) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error('work hours must use 24-hour HH:MM');
  }
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

function participant(person) {
  if (!person || typeof person.name !== 'string' || !person.name.trim() ||
      typeof person.zone !== 'string' || !person.zone.trim() || /^[+-]/.test(person.zone)) {
    throw new Error('each participant needs a name and an IANA time zone');
  }
  if (!Array.isArray(person.hours) || person.hours.length !== 2) {
    throw new Error(person.name + ' needs two work-hour boundaries');
  }
  const [start, end] = person.hours.map(clock);
  if (start >= end) throw new Error(person.name + ' must have a same-day work window');
  const days = person.days ?? DAYS.slice(1, 6);
  if (!Array.isArray(days) || !days.length || days.some(day => !DAYS.includes(day))) {
    throw new Error(person.name + ' needs valid weekdays, such as Mon or Tue');
  }

  let formatter;
  try {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: person.zone, year: 'numeric', month: '2-digit', day: '2-digit',
      weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
  } catch {
    throw new Error(person.name + ' has an invalid time zone: ' + person.zone);
  }
  return { name: person.name, zone: person.zone, formatter, start, end, days: new Set(days) };
}

function localTime(person, time) {
  const parts = Object.fromEntries(
    person.formatter.formatToParts(time).map(({ type, value }) => [type, value]),
  );
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  return {
    label: parts.year + '-' + parts.month + '-' + parts.day + ' ' + parts.hour + ':' + parts.minute,
    working: person.days.has(parts.weekday) && minute >= person.start && minute < person.end,
  };
}

export function findSlots(config) {
  if (!config || typeof config !== 'object') throw new Error('expected a configuration object');
  const day = utcDate(config.date);
  const { duration = 30, step = 15, limit = 5 } = config;
  for (const [name, value, max] of [['duration', duration, 1440], ['step', step, 1440], ['limit', limit, 1440]]) {
    if (!Number.isInteger(value) || value < 1 || value > max) {
      throw new Error(name + ' must be an integer from 1 to ' + max);
    }
  }
  if (!Array.isArray(config.people) || !config.people.length) {
    throw new Error('provide at least one participant in people');
  }
  const people = config.people.map(participant);
  const timelines = people.map(person => {
    // Prefix sums make each candidate a pair of lookups per participant.
    const outside = [0];
    const labels = [];
    for (let minute = 0; minute <= 1440; minute++) {
      const local = localTime(person, day + minute * MINUTE);
      labels.push(local.label);
      outside.push(outside[minute] + Number(!local.working));
    }
    return { person, outside, labels };
  });

  const slots = [];
  for (let start = 0; start + duration <= 1440; start += step) {
    const end = start + duration;
    const participants = timelines.map(({ person, outside, labels }) => ({
      name: person.name,
      zone: person.zone,
      localStart: labels[start],
      localEnd: labels[end],
      outsideMinutes: outside[end] - outside[start],
    }));
    let worst = 0;
    let total = 0;
    for (const entry of participants) {
      worst = Math.max(worst, entry.outsideMinutes);
      total += entry.outsideMinutes;
    }
    slots.push({
      utcStart: new Date(day + start * MINUTE).toISOString(),
      utcEnd: new Date(day + end * MINUTE).toISOString(),
      worst,
      total,
      participants,
    });
  }
  return slots.sort((a, b) => a.worst - b.worst || a.total - b.total ||
    a.utcStart.localeCompare(b.utcStart)).slice(0, limit);
}

// Choose one slot per UTC week. Ties retain the single-meeting ordering.
export function planRotation(config, weeks) {
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 26) {
    throw new Error('weeks must be an integer from 1 to 26');
  }
  const first = utcDate(config?.date);
  const totals = [];
  const meetings = [];
  for (let week = 0; week < weeks; week++) {
    const date = new Date(first + week * 7 * 1440 * MINUTE).toISOString().slice(0, 10);
    const slots = findSlots({ ...config, date, limit: 1440 });
    let best;
    let bestScore;
    for (const slot of slots) {
      const score = slot.participants.map((p, i) => (totals[i] ?? 0) + p.outsideMinutes);
      score.sort((a, b) => b - a);
      const difference = bestScore && score.findIndex((value, i) => value !== bestScore[i]);
      if (!bestScore || (difference >= 0 && score[difference] < bestScore[difference])) {
        bestScore = score;
        best = slot;
      }
    }
    best.participants.forEach((person, i) => {
      totals[i] = (totals[i] ?? 0) + person.outsideMinutes;
      person.cumulativeMinutes = totals[i];
    });
    meetings.push(best);
  }
  return meetings;
}

function main(args) {
  const usage = 'node handoff.mjs <config.json> [--weeks N] [--json]';
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log('Usage: ' + usage);
    return;
  }
  const json = args.at(-1) === '--json';
  if (json) args.pop();
  const rotate = args[1] === '--weeks' && args.length === 3;
  if (!args[0] || (args.length !== 1 && !rotate)) {
    throw new Error('usage: ' + usage);
  }
  const config = JSON.parse(readFileSync(args[0], 'utf8').replace(/^\uFEFF/, ''));
  const slots = rotate ? planRotation(config, Number(args[2])) : findSlots(config);
  if (json) {
    console.log(JSON.stringify(slots, null, 2));
    return;
  }
  for (const slot of slots) {
    const endClock = slot.utcEnd.slice(0, 10) === slot.utcStart.slice(0, 10)
      ? slot.utcEnd.slice(11, 16) : '24:00';
    console.log(slot.utcStart.slice(0, 10) + ' ' + slot.utcStart.slice(11, 16) +
      '–' + endClock + ' UTC  |  outside work: ' +
      slot.worst + ' min max per person, ' + slot.total + ' min total');
    for (const person of slot.participants) {
      const running = rotate ? ', ' + person.cumulativeMinutes + ' min cumulative' : '';
      console.log('  ' + person.name + ' (' + person.zone + '): ' +
        person.localStart + ' → ' + person.localEnd + '  (' + person.outsideMinutes +
        ' min outside work' + running + ')');
    }
    console.log();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error('Handoff Compass: ' + error.message);
    process.exitCode = 1;
  }
}
