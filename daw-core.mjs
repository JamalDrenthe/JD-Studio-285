const maxFile = 20 * 1024 * 1024;
function number(value, lower, upper, label) {
  if (!Number.isFinite(value) || value < lower || value > upper) {
    throw new RangeError(`${label}: expected ${lower}–${upper}`);
  }
  return value;
}

export async function decodeSample(ctx, file) {
  if (!file || !Number.isInteger(file.size) || file.size < 12 ||
      file.size > maxFile || typeof file.arrayBuffer !== 'function') {
    throw new RangeError('Choose an audio file of at most 20 MiB.');
  }
  const audio = await ctx.decodeAudioData(await file.arrayBuffer());
  if (!audio.length || audio.duration > 30 || audio.numberOfChannels > 2) {
    throw new RangeError('Use a mono or stereo sample of at most 30 seconds.');
  }
  return audio;
}

export function patternPlan({ bpm, bars = 1, tracks = [] }) {
  number(bpm, 40, 240, 'BPM');
  if (!Number.isInteger(bars) || bars < 1 || bars > 8) throw new RangeError('Use 1–8 bars.');
  if (!Array.isArray(tracks) || tracks.length < 1 || tracks.length > 8) throw new RangeError('Use 1–8 tracks.');
  const step = 60 / bpm / 4;
  const length = 16 * bars * step;
  let end = length;
  const events = [];
  for (const [track, { buffer, steps, gain = 0.75, pan = 0, filter = 20000, muted = false }] of tracks.entries()) {
    if (!Array.isArray(steps) || steps.length !== 16 || steps.some(v => typeof v !== 'boolean')) {
      throw new TypeError('Expected 16 boolean steps per track.');
    }
    number(gain, 0, 1, 'Gain');
    number(pan, -1, 1, 'Pan');
    number(filter, 40, 20000, 'Low-pass cutoff');
    if (!buffer || muted) continue;
    number(buffer.duration, 0.001, 30, 'Sample duration');
    for (let bar = 0; bar < bars; bar++) {
      steps.forEach((on, index) => {
        if (!on) return;
        const time = (bar * 16 + index) * step;
        end = Math.max(end, time + buffer.duration);
        events.push({ track, time, buffer, gain, pan, filter });
      });
    }
  }
  events.sort((a, b) => a.time - b.time || a.track - b.track);
  return { events, length, end };
}

export function schedulePattern(ctx, plan, start, destination = ctx.destination) {
  if (!Number.isFinite(start) || start < ctx.currentTime) throw new RangeError('Start time is in the past.');
  const master = ctx.createGain();
  master.gain.value = Math.min(1, 1 / Math.max(1, new Set(plan.events.map(e => e.track)).size));
  master.connect(destination);
  const chains = new Map(), active = new Set();
  let disposed = false, finish;
  const finished = new Promise(resolve => { finish = resolve; });
  function clean() {
    if (disposed) return;
    disposed = true;
    for (const chain of chains.values()) chain.forEach(n => n.disconnect());
    master.disconnect();
    finish();
  }
  for (const { track, time, buffer, gain, pan, filter } of plan.events) {
    if (!chains.has(track)) {
      const fx = ctx.createBiquadFilter(), level = ctx.createGain(), panner = ctx.createStereoPanner();
      fx.type = 'lowpass';
      fx.frequency.value = Math.min(filter, ctx.sampleRate / 2 - 1);
      fx.Q.value = 0;
      level.gain.value = gain;
      panner.pan.value = pan;
      fx.connect(level).connect(panner).connect(master);
      chains.set(track, [fx, level, panner]);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(chains.get(track)[0]);
    active.add(source);
    source.onended = () => {
      source.disconnect();
      active.delete(source);
      if (active.size === 0) clean();
    };
    source.start(start + time);
  }
  if (active.size === 0) clean();
  return {
    finished,
    stop() {
      for (const source of active) {
        try { source.stop(); } catch { /* Already ended. */ }
      }
      clean();
    }
  };
}

export async function renderPattern(plan, sampleRate = 44100) {
  number(sampleRate, 8000, 48000, 'Sample rate');
  number(plan.end, 0.001, 79, 'Render duration');
  const ctx = new OfflineAudioContext(2, Math.ceil(plan.end * sampleRate), sampleRate);
  schedulePattern(ctx, plan, 0);
  return ctx.startRendering();
}

export function wav16(buffer) {
  const { numberOfChannels: channels, length, sampleRate } = buffer;
  if (![1, 2].includes(channels) || !Number.isInteger(length) || length < 1 || length > 80 * 48000) {
    throw new RangeError('Invalid WAV channel count or duration.');
  }
  number(sampleRate, 8000, 48000, 'Sample rate');
  const raw = new ArrayBuffer(44 + length * channels * 2), view = new DataView(raw);
  const tag = (offset, value) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  tag(0, 'RIFF'); view.setUint32(4, raw.byteLength - 8, true);
  tag(8, 'WAVE'); tag(12, 'fmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  tag(36, 'data'); view.setUint32(40, length * channels * 2, true);
  const planes = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
  for (let i = 0; i < length; i++) {
    for (let j = 0; j < channels; j++) {
      const sample = planes[j][i];
      const normalized = Number.isFinite(sample) ? Math.min(1, Math.max(-1, sample)) : 0;
      view.setInt16(44 + 2 * (i * channels + j), Math.round(normalized * (normalized < 0 ? 32768 : 32767)), true);
    }
  }
  return raw;
}
