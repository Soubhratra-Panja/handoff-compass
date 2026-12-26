import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import planner from './planner.js';
export const { findSlots, planRotation } = planner;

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
