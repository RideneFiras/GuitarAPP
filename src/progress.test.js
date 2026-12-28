import { beforeEach, expect, test } from 'vitest';
import { all, latest, mark, merge } from './progress.js';
const row = (at, day, finished = 0) => ({ song: 'ode', level: 'notes', at, finished, played_at: `2026-12-${day}T10:00:00Z` });
beforeEach(() => { globalThis.localStorage = {}; });

test('the newest place wins and finishes are never lost', () => {
  expect(merge({ 'ode/notes': row(4, 20, 3) }, [row(9, 21, 1)])['ode/notes']).toMatchObject({ at: 9, finished: 3 });
  expect(merge({ 'ode/notes': row(4, 22) }, [row(9, 21, 2)])['ode/notes']).toMatchObject({ at: 4, finished: 2 });
});
test('songs from another device are added', () => expect(Object.keys(merge({}, [row(1, 20)]))).toEqual(['ode/notes']));
test('marking keeps a place per song and counts finishes', () => {
  mark('ode', 'notes', 5); mark('grace', 'chords', 0, true); mark('grace', 'chords', 0, true);
  expect(all()['grace/chords'].finished).toBe(2); expect(latest().song).toBe('ode');
});
test('progress from the first version is kept', () => {
  localStorage.again = JSON.stringify({ last: { id: 'saints', level: 'notes', at: 7 } }); expect(latest()).toMatchObject({ song: 'saints', at: 7 });
});
