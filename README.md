# Handoff Compass

Find meeting times that share the inconvenience when teammates' working hours barely overlap. Handoff Compass runs locally with Node.js 20 or later and has no package dependencies.

## Try it

```sh
node handoff.mjs example.json
node handoff.mjs example.json --json
node handoff.mjs example.json --weeks 4
node --test handoff.test.mjs
```

The example brings together teammates in New York, London, and Kolkata. Its top result starts at **12:15 UTC** and asks the New York and Kolkata teammates to spend 45 minutes each outside their working hours.

## Rotate the inconvenience

Add `--weeks 4` to plan one meeting per week for a month. With teams that can meet only at 08:00 and 15:00 UTC respectively, the planner can alternate slots so both teams share the early or late meetings. Use `--weeks 4 --json` to export the schedule with each person's running total in `cumulativeMinutes`.

For each of 1–26 weeks, the planner considers every candidate start on the same UTC weekday, recalculating local time for daylight saving. It minimizes the largest cumulative burden first, then the next largest, and so on. Ties use the usual single-meeting ranking. This is a greedy weekly choice. Past meetings stay fixed as the planner schedules later weeks.

## Configure your team

Copy `example.json` and edit these fields.

| Field | Meaning |
| --- | --- |
| `date` | The UTC calendar date to search, in `YYYY-MM-DD` format |
| `duration` | Meeting length in minutes, default 30 |
| `step` | Minutes between candidate start times, default 15 |
| `limit` | Maximum number of results, default 5 |
| `people` | A list of participants with a `name`, IANA `zone`, and two local `hours` in 24-hour format |
| `people[].days` | Optional local workdays such as `["Sun", "Mon", "Tue"]`, default Monday through Friday |

### How rankings work

For each candidate, the tool counts the real minutes each person would spend outside their working hours. It sorts by the highest individual burden first, then by the total burden, then by earliest UTC start. A 60-minute meeting split into 30 inconvenient minutes for each of two people therefore ranks ahead of a meeting that puts all 60 inconvenient minutes on one person.

Meetings must fit within the specified UTC day. Each person has one same-day work window. Local weekdays and daylight saving changes come from the time zone data in Node.js.
