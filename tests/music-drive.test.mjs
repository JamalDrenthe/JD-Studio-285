import test from 'node:test';
import assert from 'node:assert/strict';
import { changeMusicDrive, musicTrail, readMusicDrive, safeMusicLink, normalizeMusicTrack } from '../assets/music-drive-data.mjs';
const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32), d = 'd'.repeat(32);
const make = (current, id, type, parent = null, fields = {}) => changeMusicDrive(current, {
  kind: 'create', id, type, parent, fields: { name: id[0], ...fields },
});
const move = (current, id, parent, fields) => changeMusicDrive(current, { kind: 'edit', id, parent, fields });

test('nested folders and track metadata round trip, including rename and move', () => {
  let state = readMusicDrive();
  state = make(state, a, 'folder', null, { name: 'Beats' });
  state = make(state, b, 'folder', a, { name: 'Demo’s' });
  state = make(state, c, 'track', b, { name: 'Snare', bpm: '99.25', notes: 'Herhaal na de brug', link: 'https://example.com/song' });
  assert.equal(state.revision, 3);
  assert.deepEqual(musicTrail(state.items, b).map(item => item.name), ['Beats', 'Demo’s']);
  state = move(state, c, a, { ...state.items.find(item => item.id === c), name: 'Warp' });
  const result = readMusicDrive(state);
  assert.equal(result.items.find(item => item.id === c).parent, a);
  assert.equal(result.items.find(item => item.id === c).name, 'Warp');
  assert.equal(result.items.find(item => item.id === c).bpm, 99.25);
  assert.equal(result.items.find(item => item.id === c).link, 'https://example.com/song');
});

test('rejects graph cycles, nonempty delete, missing parents and duplicate sibling names', () => {
  let state = make(readMusicDrive(), a, 'folder', null, { name: 'Folder' });
  state = make(state, b, 'folder', a, { name: 'Sub' });
  state = make(state, c, 'track', b);
  assert.throws(() => move(state, a, b, { name: 'Folder' }), /mapstructuur/);
  assert.throws(() => move(state, a, a, { name: 'Folder' }), /mapstructuur/);
  assert.throws(() => make(state, d, 'track', d), /bestaat niet meer/);
  assert.throws(() => make(state, d, 'folder', null, { name: 'folder' }), /bestaat al/);
  assert.throws(() => changeMusicDrive(state, { kind: 'delete', id: b }), /Verplaats eerst/);
  const left = changeMusicDrive(state, { kind: 'delete', id: c });
  assert.equal(changeMusicDrive(left, { kind: 'delete', id: b }).items.length, 1);
});

test('does not silently replace corrupt libraries and rejects unsafe external links', () => {
  const state = make(readMusicDrive(), a, 'folder');
  assert.throws(() => readMusicDrive({ ...state, revision: 0 }));
  assert.throws(() => readMusicDrive({ ...state, payload: '{{' }));
  assert.throws(() => normalizeMusicTrack({ link: 'javascript:alert(1)' }), /HTTPS/);
  assert.equal(safeMusicLink('https://name:password@example.com'), '');
  assert.equal(safeMusicLink('http://example.com/'), '');
  assert.throws(() => normalizeMusicTrack({ bpm: 0 }), /BPM/);
  assert.throws(() => normalizeMusicTrack({ releaseDate: '2027-02-31' }), /releasedatum/);
  assert.equal(normalizeMusicTrack({ releaseDate: '2028-02-29' }).releaseDate, '2028-02-29');
  assert.equal(normalizeMusicTrack({ status: 'admin' }).status, 'idee');
});

test('prevents an older session with stale expectedRevision from overwriting newer changes', () => {
  let state = make(readMusicDrive(), a, 'track', null, { name: 'Versie 1', bpm: 120 });
  const staleRevision = state.revision; // revision 1
  // Newer session updates track to revision 2
  state = changeMusicDrive(state, {
    kind: 'edit',
    id: a,
    parent: null,
    fields: { name: 'Versie 2 (nieuw)', bpm: 128 },
    expectedRevision: staleRevision,
  });
  assert.equal(state.revision, 2);
  // Older session tries to save over revision 2 with staleRevision = 1
  assert.throws(
    () =>
      changeMusicDrive(state, {
        kind: 'edit',
        id: a,
        parent: null,
        fields: { name: 'Oude overschrijving', bpm: 95 },
        expectedRevision: staleRevision,
      }),
    /Conflict/,
  );
  assert.equal(state.items[0].name, 'Versie 2 (nieuw)');
});
