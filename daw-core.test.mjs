import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patternPlan, wav16, decodeSample } from './daw-core.mjs';
const steps = Array.from({ length: 16 }, (_, i) => i % 4 === 0);
const track = { steps, buffer: { duration: 0.08 } };
test('BPM-to-clock and sorted events for two bars', () => {
  const result = patternPlan({ bpm: 120, bars: 2, tracks: [track] });
  assert.equal(result.length, 4);
  assert.deepEqual(result.events.map(x => x.time), [0, .5, 1, 1.5, 2, 2.5, 3, 3.5]);
});
test('retains the sample tail when last beat extends beyond the bar', () => {
  const result = patternPlan({ bpm: 120, tracks: [{ ...track, buffer: { duration: 1 } }] });
  assert.equal(result.end, 2.5);
});
test('muted track produces no events', () => {
  assert.equal(patternPlan({ bpm: 100, tracks: [{ ...track, muted: true }] }).events.length, 0);
});
test('bad BPM, step schema, gain, pan and cutoff fail loudly', () => {
  assert.throws(() => patternPlan({ bpm: 0, tracks: [track] }), RangeError);
  for (const override of [{ steps: [] }, { gain: 2 }, { pan: -2 }, { filter: 20 }]) {
    assert.throws(() => patternPlan({ bpm: 120, tracks: [{ ...track, ...override }] }));
  }
});
test('WAV has PCM header and correctly clips and interleaves samples', () => {
  const raw = wav16({ numberOfChannels: 2, length: 2, sampleRate: 44100, getChannelData: ch => ch ?
    new Float32Array([0.25, 2]) : new Float32Array([-2, NaN]) });
  assert.equal(Buffer.from(raw).toString('ascii', 0, 4), 'RIFF');
  assert.equal(Buffer.from(raw).toString('ascii', 8, 12), 'WAVE');
  const v = new DataView(raw);
  assert.equal(v.getUint16(22,true), 2); assert.equal(v.getUint32(40,true), 8);
  assert.deepEqual([44,46,48,50].map(i=>v.getInt16(i,true)), [-32768,8192,0,32767]);
});
test('oversized file rejected before decode', async () => {
  let calls = 0;
  await assert.rejects(() => decodeSample({ decodeAudioData: () => { calls++; } },
    { size: 99 * 1024 * 1024, arrayBuffer() { calls++; } }), RangeError);
  assert.equal(calls, 0);
});
