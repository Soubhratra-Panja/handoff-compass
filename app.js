'use strict';
const demo = {
  date: '2026-07-07',
  duration: 60,
  step: 15,
  limit: 4,
  people: [
    { name: 'Maya', zone: 'America/New_York', hours: ['09:00', '17:00'] },
    { name: 'Ellis', zone: 'Europe/London', hours: ['09:00', '17:00'] },
    { name: 'Anika', zone: 'Asia/Kolkata', hours: ['09:30', '18:00'] },
  ],
};
const $ = (id) => document.getElementById(id);
const text = (id, t) => {
  $(id).textContent = t;
};
const add = (parent, tag, value = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = value;
  node.className = className;
  parent.append(node);
  return node;
};
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dateText = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const hour = (iso) => iso.slice(11, 16);
const start = (slot) => hour(slot.utcStart);
const span = (slot) => start(slot) + ' – ' + hour(slot.utcEnd);
const minute = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const config = () => ({
  date: $('date').value,
  people,
  duration: +$('duration').value,
  step: +$('step').value,
  limit: 1440,
});
let people, bands, choices, selected, all, rotation, editing;
const colors = ['#5348b7', '#136860', '#943c24', '#804164', '#285491'];
function plan() {
  $('export').disabled = true;
  $('error').hidden = true;
  try {
    const cfg = config();
    const count = +$('weeks').value;
    rotation = count > 1;
    bands = [];
    all = Compass.findSlots(cfg, bands);
    choices = rotation ? Compass.planRotation(cfg, count) : all.slice(0, 5);
    text('list-label', rotation ? 'Weekly rotation' : 'Ranked times');
    text(
      'detail',
      rotation
        ? 'One meeting each week. Select a date to view its local times.'
        : 'Ordered by the most time any teammate spends outside work.',
    );
    text(
      'explain',
      rotation
        ? 'Each choice balances accumulated minutes outside work. Calendar export includes all weeks.'
        : 'Ties favor fewer minutes outside work across the team, then the earlier start.',
    );
    $('options').replaceChildren();
    choices.forEach((slot, i) => {
      const b = add($('options'), 'button', '', 'pick');
      add(b, 'span', String(i + 1).padStart(2, '0'), 'num');
      const info = add(b, 'span');
      add(info, 'b', start(slot) + ' UTC');
      add(info, 'small', rotation ? dateText(slot.utcStart) : slot.total + ' min across team');
      add(b, 'span', slot.worst + 'm', 'badge');
      b.onclick = () => select(slot);
    });
    $('manual').step = cfg.step;
    $('manual').max = Math.floor((1440 - cfg.duration) / cfg.step) * cfg.step;
    $('manual').hidden = rotation;
    document.querySelector('.slide').hidden = rotation;
    $('export').textContent = rotation ? '↓  Save full schedule' : '↓  Save calendar';
    $('result').hidden = false;
    select(choices[0]);
    $('export').disabled = false;
  } catch (error) {
    text('error', error.message);
    $('error').hidden = false;
    $('result').hidden = true;
  }
}
function select(slot) {
  selected = slot;
  const pos = choices.indexOf(slot);
  if (rotation) {
    bands = [];
    Compass.findSlots({ ...config(), date: slot.utcStart.slice(0, 10), limit: 1 }, bands);
  }
  const startMin = minute(start(slot)),
    duration = +$('duration').value;
  $('manual').value = startMin;
  $('manual').setAttribute('aria-valuetext', start(slot) + ' UTC');
  text('readout', start(slot) + ' UTC');
  text(
    'selection',
    rotation
      ? 'Week ' + (pos + 1) + ' of ' + choices.length
      : pos === 0
        ? 'Best match'
        : pos > 0
          ? 'Option ' + (pos + 1)
          : 'Custom time',
  );
  text('time', span(slot) + ' UTC');
  text('when', dateText(slot.utcStart) + '   ·   ' + duration + ' minutes');
  text('worst', slot.worst + ' min');
  Array.from($('options').children).forEach((opt, i) =>
    opt.setAttribute('aria-pressed', String(i === pos)),
  );
  $('rows').replaceChildren();
  slot.participants.forEach((person, i) => {
    const item = add($('rows'), 'div', '', 'teammate');
    const details = add(item, 'button', '', 'profile');
    details.onclick = () => edit(i);
    details.title = 'Edit ' + person.name;
    const avatar = add(details, 'span', Array.from(person.name)[0].toUpperCase(), 'avatar');
    avatar.style.color = colors[i % colors.length];
    const bio = add(details, 'span');
    add(bio, 'b', person.name);
    add(bio, 'small', person.zone.split('/').pop().replaceAll('_', ' '));
    const middle = add(item, 'div', '', 'middle');
    const track = add(middle, 'div', '', 'track');
    function block(a, b, c) {
      const mark = add(track, 'div', '', c);
      mark.style.left = a / 14.4 + '%';
      mark.style.width = (b - a) / 14.4 + '%';
    }
    for (const [a, b] of bands[i]) block(a, b, 'work');
    block(startMin, startMin + duration, 'meeting');
    if (!rotation)
      track.onclick = (e) => {
        const box = track.getBoundingClientRect();
        const target = ((e.clientX - box.left) / box.width) * 1440;
        select(
          all.reduce((best, candidate) =>
            Math.abs(minute(start(candidate)) - target) < Math.abs(minute(start(best)) - target)
              ? candidate
              : best,
          ),
        );
      };
    const different = person.localStart.slice(0, 10) !== slot.utcStart.slice(0, 10);
    const crosses = person.localEnd.slice(0, 10) !== person.localStart.slice(0, 10);
    add(
      middle,
      'small',
      hour(person.localStart) +
        ' – ' +
        hour(person.localEnd) +
        (crosses ? ' +1d' : '') +
        ' local' +
        (different ? ' · ' + person.localStart.slice(5, 10) : ''),
    );
    const value = add(item, 'div', '', 'outside');
    add(
      value,
      'b',
      person.outsideMinutes ? person.outsideMinutes + ' min' : 'In hours',
      person.outsideMinutes ? 'warn' : 'ok',
    );
    if (rotation) add(value, 'small', person.cumulativeMinutes + 'm total');
  });
  text(
    'hint',
    rotation
      ? 'Cumulative minutes include this meeting. Select a name to edit work hours.'
      : 'Choose a name to edit hours, or click a timeline to try a different time.',
  );
  $('add').disabled = people.length >= 12;
}
function reset() {
  people = structuredClone(demo.people);
  const next = new Date();
  next.setUTCDate(next.getUTCDate() + 1);
  while ([0, 6].includes(next.getUTCDay())) next.setUTCDate(next.getUTCDate() + 1);
  $('date').value = next.toISOString().slice(0, 10);
  $('duration').value = demo.duration;
  $('step').value = demo.step;
  $('weeks').value = 1;
  plan();
}
const zones = new Set([
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'Europe/London',
  ...(Intl.supportedValuesOf?.('timeZone') || []),
]);
for (const zone of [...zones].sort()) add($('zones'), 'option').value = zone;
for (const day of days) {
  const label = add($('days'), 'label');
  const box = add(label, 'input');
  box.type = 'checkbox';
  box.value = day;
  add(label, 'span', day);
}
const checks = () => Array.from($('days').querySelectorAll('input'));
function edit(i) {
  editing = i;
  const p = people[i] || {
    name: '',
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    hours: ['09:00', '17:00'],
  };
  text('action', i === -1 ? 'Add teammate' : 'Edit teammate');
  $('name').value = p.name;
  $('zone').value = p.zone;
  $('start').value = p.hours[0];
  $('end').value = p.hours[1];
  $('remove').hidden = i === -1 || people.length === 1;
  checks().forEach((c) => (c.checked = (p.days || days.slice(0, 5)).includes(c.value)));
  text('problem', '');
  $('person').showModal();
}
$('person-form').onsubmit = (e) => {
  e.preventDefault();
  const person = {
    name: $('name').value.trim(),
    zone: $('zone').value.trim(),
    hours: [$('start').value, $('end').value],
    days: checks()
      .filter((c) => c.checked)
      .map((c) => c.value),
  };
  try {
    Compass.findSlots({ ...demo, people: [person], limit: 1 });
    if (editing < 0) people.push(person);
    else people[editing] = person;
    $('person').close();
    plan();
  } catch (err) {
    text('problem', err.message);
  }
};
$('remove').onclick = () => {
  people.splice(editing, 1);
  $('person').close();
  plan();
};
$('cancel').onclick = () => $('person').close();
$('add').onclick = () => edit(-1);
$('reset').onclick = reset;
$('settings').onchange = plan;
$('settings').onsubmit = (e) => {
  e.preventDefault();
  plan();
};
$('manual').oninput = () => select(all.find((s) => minute(start(s)) === +$('manual').value));
$('export').onclick = () => {
  const stamp = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Handoff Compass//Team Meeting//EN'];
  for (const slot of rotation ? choices : [selected]) {
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + stamp(slot.utcStart) + '-' + stamp(slot.utcEnd) + '@handoff-compass',
      'DTSTAMP:' + stamp(new Date().toISOString()),
      'DTSTART:' + stamp(slot.utcStart),
      'DTEND:' + stamp(slot.utcEnd),
      'SUMMARY:Team handoff',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR', '');
  const a = document.createElement('a');
  a.download = 'handoff.ics';
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
reset();
