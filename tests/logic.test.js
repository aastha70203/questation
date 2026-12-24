import test from 'node:test';
import assert from 'node:assert/strict';
import { titleFrom, guessHobby, ideasFor, pick, isMissed, parseICS, freeSlots, calendarLink, hobbyHistory, KIND_MESSAGES, nearSpot, distanceKm, merge, photoIds, sharedRows } from '../js/logic.js';

const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime(); // 4 Jan 2027 is a Monday
const ics = (...body) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', ...body, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

test('quest titles drop the lead-in words', () => {
  assert.equal(titleFrom('i wanna go for a 5 km run'), '5 km run');
  assert.equal(titleFrom('go to Cubbon Park and read'), 'go to Cubbon Park and read');
});

test('hobby guesses match whole words only', () => {
  assert.equal(guessHobby('5 km run'), 'running');
  assert.equal(guessHobby('draw a tree'), 'drawing');
  assert.equal(guessHobby('try Afghani food places'), 'food exploration');
  assert.equal(guessHobby('take a break'), '');
  assert.equal(guessHobby('brunch'), '');
});

test('random ideas do not repeat straight away', () => {
  const ideas = ideasFor(['drawing']);
  assert.notEqual(pick(ideas, ideas[0], () => 0).title, ideas[0].title);
  assert.equal(ideasFor(['pottery'])[0].hobby, 'pottery');
});

test('missed means a planned time has passed', () => {
  assert.equal(isMissed({ status: 'upcoming', at: 5 }, 10), true);
  assert.equal(isMissed({ status: 'upcoming', at: 0 }, 10), false);
  assert.equal(isMissed({ status: 'done', at: 5 }, 10), false);
});

test('calendar: single, all-day, free and cancelled events', () => {
  const now = at(4, 7);
  assert.deepEqual(parseICS(ics('DTSTART:20270104T090000', 'DTEND:20270104T100000'), now), [[at(4, 9), at(4, 10)]]);
  assert.deepEqual(parseICS(ics('DTSTART;VALUE=DATE:20270104', 'DTEND;VALUE=DATE:20270105'), now), []);
  assert.deepEqual(parseICS(ics('DTSTART:20270104T090000', 'DURATION:PT1H', 'TRANSP:TRANSPARENT'), now), []);
  assert.deepEqual(parseICS(ics('DTSTART:20270104T090000', 'DURATION:PT1H', 'STATUS:CANCELLED'), now), []);
});

test('calendar: weekly repeats, skipped dates and alarms', () => {
  const busy = parseICS(ics('DTSTART:20270104T090000', 'DTEND:20270104T100000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4',
    'EXDATE:20270106T090000', 'BEGIN:VALARM', 'DURATION:PT5M', 'END:VALARM'), at(4, 7));
  assert.deepEqual(busy.map((b) => b[0]), [at(4, 9), at(11, 9), at(13, 9)]);
});

test('free time avoids busy hours and stays in the daytime', () => {
  const slots = freeSlots([[at(4, 8), at(4, 20)]], at(4, 6));
  assert.equal(slots[0], at(5, 8));
  assert.ok(slots.every((s) => new Date(s).getHours() >= 8 && new Date(s).getHours() <= 19));
});

test('google calendar link carries title, time and place', () => {
  const url = new URL(calendarLink({ title: 'draw a tree', where: 'Cubbon Park', at: Date.UTC(2027, 0, 4, 9) }));
  assert.equal(url.searchParams.get('dates'), '20270104T090000Z/20270104T100000Z');
  assert.equal(url.searchParams.get('location'), 'Cubbon Park');
});

test('hobby history lists finished quests, newest first', () => {
  const quests = [{ hobby: 'a', status: 'done', doneAt: 1 }, { hobby: 'a', status: 'done', doneAt: 2 }, { hobby: 'a', status: 'upcoming' }];
  assert.deepEqual(hobbyHistory(quests, 'a').map((q) => q.doneAt), [2, 1]);
});

test('a kind message can be picked without a previous one', () => {
  assert.equal(pick(KIND_MESSAGES, undefined, () => 0).length, 2);
  assert.equal(pick([5, 6], undefined, () => 0.9), 6);
});

test('being at a place is judged by its outline, with a little slack', () => {
  const park = { name: 'park', lat: 12.976, lon: 77.592, box: [12.970, 12.982, 77.588, 77.598] };
  const town = { name: 'far one', lat: 19, lon: 72, box: [19, 19.001, 72, 72.001] };
  assert.equal(nearSpot({ lat: 12.975, lon: 77.595, accuracy: 20 }, [town, park]).spot.name, 'park');
  assert.equal(nearSpot({ lat: 12.984, lon: 77.595, accuracy: 20 }, [park]).near, true);
  assert.equal(nearSpot({ lat: 13.05, lon: 77.595, accuracy: 20 }, [park]).near, false);
  assert.ok(Math.abs(distanceKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 111.2) < 0.5);
});

const journal = (extra) => ({ ready: true, name: '', about: '', avatar: '', hobbies: [], past: [], quests: [], profileAt: 0, ...extra });
const q = (id, changed, title = id) => ({ id, made: changed, changed, title, photos: [] });

test('sync keeps quests from both sides and the latest edit of each', () => {
  const out = merge(journal({ quests: [q('a', 5, 'new'), q('b', 1, 'old')] }), journal({ quests: [q('b', 9, 'newer'), q('c', 2)] }));
  assert.deepEqual(out.quests.map((x) => x.title).sort(), ['c', 'new', 'newer']);
});

test('sync: newest profile wins, a new browser keeps both sets of hobbies', () => {
  const local = journal({ hobbies: ['drawing'], profileAt: 1 });
  const remote = journal({ name: 'me', hobbies: ['reading'], profileAt: 9 });
  assert.deepEqual(merge(local, remote).hobbies, ['reading']);
  assert.deepEqual(merge(local, remote, true).hobbies, ['reading', 'drawing']);
  assert.equal(merge(local, remote).name, 'me');
  assert.equal(merge(local, undefined), local);
});

test('photo ids include the avatar and skip old inline pictures', () => {
  assert.deepEqual(photoIds(journal({ avatar: 'a', quests: [{ photos: ['b', 'data:x', 'a'] }] })), ['a', 'b']);
});

test('only finished quests are shared, and never the place or plan', () => {
  const d = journal({ displayName: 'ann', quests: [
    { id: 'a', status: 'done', doneAt: Date.UTC(2027, 0, 4), made: 1, title: 'run', hobby: 'running', where: 'home street', around: 'café', photos: ['p1', 'data:x'], explore: true },
    { id: 'b', status: 'upcoming', title: 'later', photos: [] },
    { id: 'c', status: 'deleted', doneAt: 5, title: 'gone', photos: [] },
  ] });
  const rows = sharedRows(d, 'u1');
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { user_id: 'u1', id: 'a', title: 'run', hobby: 'running', done_at: '2027-01-04T00:00:00.000Z', photos: ['p1'], explore: true, author_name: 'ann' });
});

test('sync carries the name shown to friends and the follow setting', () => {
  const out = merge(journal({ profileAt: 1 }), journal({ displayName: 'ann', followMode: 'open', profileAt: 2 }));
  assert.equal(out.displayName, 'ann');
  assert.equal(out.followMode, 'open');
});

test('one sentence fills in the time, place and what comes after', async () => {
  const { readPlan } = await import('../js/logic.js');
  const now = new Date(2027, 0, 6, 14, 30).getTime(); // a wednesday, 2:30 pm
  const at = (...a) => new Date(2027, ...a).getTime();

  let p = readPlan('i wanna try afghani food at Kabul Darbar tomorrow 7pm then a walk', now);
  assert.deepEqual(p, { title: 'try afghani food', where: 'Kabul Darbar', around: 'a walk after', at: at(0, 7, 19, 0) });

  p = readPlan('go for a 5 km run in Cubbon Park on saturday morning', now);
  assert.deepEqual(p, { title: '5 km run', where: 'Cubbon Park', around: '', at: at(0, 9, 9, 0) });

  p = readPlan('read a book at the lake at 9:30 am', now); // already past today, so tomorrow
  assert.deepEqual(p, { title: 'read a book', where: 'the lake', around: '', at: at(0, 7, 9, 30) });

  assert.equal(readPlan('draw a tree tonight', now).at, at(0, 6, 20, 0));
  assert.equal(readPlan('draw a tree in 2 hours', now).at, now + 7200000);
  assert.equal(readPlan('paint on 25th jan', now).at, at(0, 25, 10, 0));
  assert.equal(readPlan('paint on next wednesday', now).at, at(0, 13, 10, 0));
  assert.equal(readPlan('swim at 18:15', now).at, at(0, 6, 18, 15));
  assert.equal(readPlan('swim this weekend', now).at, at(0, 9, 10, 0));

  p = readPlan('walk to a random area and draw a tree', now);
  assert.deepEqual(p, { title: 'walk to a random area and draw a tree', where: '', around: '', at: null });
  p = readPlan('go to Cubbon Park and read', now);
  assert.deepEqual(p, { title: 'go to Cubbon Park and read', where: 'Cubbon Park', around: '', at: null });
  assert.equal(readPlan('read in the rain', now).where, '');
});

test('google calendar secret addresses are recognised', async () => {
  const { isCalendarLink } = await import('../js/logic.js');
  assert.ok(isCalendarLink('https://calendar.google.com/calendar/ical/me%40gmail.com/private-0123abcd/basic.ics'));
  assert.ok(isCalendarLink('  https://calendar.google.com/calendar/ical/abc/public/basic.ics '));
  assert.ok(!isCalendarLink('https://calendar.google.com/calendar/u/0/r'));
  assert.ok(!isCalendarLink('https://evil.example/calendar/ical/x/private-1/basic.ics'));
  assert.ok(!isCalendarLink('http://calendar.google.com/calendar/ical/x/private-1/basic.ics'));
});
