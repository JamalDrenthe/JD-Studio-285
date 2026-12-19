const DATABASE = 'jd-studio-285-voice-notes';
const STORE = 'memos';
const TAGS = ['Hook idee', 'Beat / drum', 'Gesproken memo'];
const MAX_DURATION_MS = 5 * 60 * 1000;
const MAX_SIZE = 24 * 1024 * 1024;
const METER_BARS = 16;
const SVG_NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z',
  wave: 'M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4',
  download: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
};

const element = (tag, className, content) => {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (content !== undefined) item.textContent = content;
  return item;
};

const button = (text, className = '') => {
  const result = element('button', className, text);
  result.type = 'button';
  return result;
};

const svgIcon = (kind, className = 'studio-vn-icon') => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', className);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[kind] || ICONS.wave);
  svg.append(path);
  return svg;
};

export function formatVoiceDuration(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function formatVoiceSize(bytes) {
  const size = Math.max(0, Number(bytes) || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function voiceFileExtension(mime) {
  return ({ 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg',
    'audio/wav': 'wav', 'audio/webm': 'webm', 'video/mp4': 'mp4', 'video/webm': 'webm' })[mime?.toLowerCase().split(';')[0].trim()] || 'audio';
}

export function computeSignalLevels(samples, barCount = METER_BARS) {
  const count = Math.max(1, barCount);
  const bars = new Array(count).fill(0);
  if (!samples || !samples.length) return { rms: 0, peak: 0, signal: 'silent', bars };

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const centered = (samples[i] - 128) / 128;
    const mag = Math.abs(centered);
    sumSq += centered * centered;
    if (mag > peak) peak = mag;
  }
  const rms = Math.sqrt(sumSq / samples.length);

  const sliceSize = Math.max(1, Math.floor(samples.length / count));
  for (let b = 0; b < count; b++) {
    const start = b * sliceSize;
    const end = b === count - 1 ? samples.length : Math.min(samples.length, start + sliceSize);
    let slicePeak = 0;
    for (let i = start; i < end; i++) {
      const mag = Math.abs((samples[i] - 128) / 128);
      if (mag > slicePeak) slicePeak = mag;
    }
    bars[b] = slicePeak < 0.012 ? 0 : Number(Math.min(1, Math.pow(slicePeak * 2.2, 0.85)).toFixed(3));
  }

  const signal = peak < 0.015 && rms < 0.008 ? 'silent'
    : (peak >= 0.72 || rms >= 0.34) ? 'hot'
    : 'active';
  return { rms, peak, signal, bars };
}

function storage() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Lokale opslag niet beschikbaar.'));
      return;
    }
    const req = indexedDB.open(DATABASE, 1);
    let blocked = false;
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: ['uid', 'id'] }).createIndex('byUid', 'uid');
    };
    req.onblocked = () => {
      blocked = true;
      reject(new Error('VoiceNote opslag is tijdelijk niet beschikbaar.'));
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { if (blocked) req.result.close(); else resolve(req.result); };
  });
}

function transaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error || req.error || new Error('Lokale opslag niet beschikbaar.'));
    } catch (error) { reject(error); }
  });
}

function createRecorder(stream) {
  for (const mimeType of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']) {
    if (!MediaRecorder.isTypeSupported?.(mimeType)) continue;
    try { return new MediaRecorder(stream, { mimeType }); } catch { /* try default or a different supported MIME */ }
  }
  return new MediaRecorder(stream);
}

const stopStream = stream => stream?.getTracks().forEach(track => {
  try { track.stop(); } catch { /* ignore already stopped track */ }
});
const dateLabel = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
const suitableName = value => value.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 65) || 'VoiceNote';

function recordingError(error) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) return 'Geen toegang tot de microfoon. Controleer de site-instellingen van je browser.';
  if (['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError'].includes(error?.name)) return 'Er is geen beschikbare microfoon gevonden.';
  if (['NotReadableError', 'TrackStartError'].includes(error?.name)) return 'De microfoon is niet beschikbaar. Sluit andere opnameapps en probeer opnieuw.';
  return 'De opname kon niet worden gemaakt. Probeer het opnieuw.';
}

const STATE_LABELS = {
  idle: 'Klaar',
  starting: 'Microfoon openen',
  recording: 'REC · Opname',
  saving: 'Opslaan',
  error: 'Niet gereed',
};

const SIGNAL_LABELS = {
  idle: 'Uit',
  silent: 'Stil',
  active: 'Actief',
  hot: 'Piek',
  unavailable: 'Live',
};

export function mountVoiceNotes(root, { uid, onCount, onRecordingChange, onTick } = {}) {
  if (!root || typeof uid !== 'string' || !uid) return () => {};
  let closed = false, db = null, recording = null, state = 'idle', memos = [], selectedTag = TAGS[0], activeFilter = 'Alle';
  let pendingDelete = null, deleting = false;
  const urls = new Map(), events = new AbortController();
  const listen = (target, type, listener) => target.addEventListener(type, listener, { signal: events.signal });
  const cleanURLs = () => { for (const url of urls.values()) URL.revokeObjectURL(url); urls.clear(); };
  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const panel = element('div', 'studio-vn-panel');
  panel.dataset.state = 'idle';

  const deck = element('div', 'studio-vn-deck');
  const head = element('div', 'studio-vn-head');
  const intro = element('div', 'studio-vn-intro');
  intro.append(
    element('h2', 'studio-vn-heading', 'VoiceNotes'),
    element('p', 'studio-vn-description', 'Leg een hook, beat of gesproken idee vast. Je opnames blijven in deze browser bij dit Studio account. Download belangrijke opnames als back-up.'),
  );
  const privacy = element('p', 'studio-vn-privacy');
  privacy.append(svgIcon('lock'), element('span', '', 'Alleen lokaal in deze browser per account · Geen automatische upload of deling'));
  head.append(intro, privacy);

  /* Sculpted JD dark neumorphic recorder stage */
  const stage = element('div', 'studio-vn-stage');

  /* Recessed OLED telemetry + real-audio waveform bay */
  const display = element('div', 'studio-vn-display');
  const displayTop = element('div', 'studio-vn-display-top');

  const statePill = element('span', 'studio-vn-state-pill');
  const stateDot = element('span', 'studio-vn-state-dot');
  stateDot.setAttribute('aria-hidden', 'true');
  const stateText = element('span', '', 'Laden');
  statePill.append(stateDot, stateText);

  const signalLamp = element('span', 'studio-vn-signal');
  signalLamp.dataset.signal = 'idle';
  const signalDot = element('span', 'studio-vn-signal-dot');
  signalDot.setAttribute('aria-hidden', 'true');
  const signalCaption = element('span', 'studio-vn-signal-label', 'Signaal:');
  const signalText = element('span', 'studio-vn-signal-value', SIGNAL_LABELS.idle);
  signalLamp.append(signalDot, signalCaption, signalText);
  displayTop.append(statePill, signalLamp);

  const timeRow = element('div', 'studio-vn-time-row');
  const timer = element('output', 'studio-vn-timer', '00:00');
  timer.setAttribute('aria-label', 'Opnametijd');
  timer.setAttribute('aria-live', 'off');
  const maxTime = element('span', 'studio-vn-max', '/ 05:00');
  timeRow.append(timer, maxTime);

  const meter = element('div', 'studio-vn-meter');
  meter.setAttribute('aria-hidden', 'true');
  meter.dataset.live = 'false';
  meter.dataset.reducedMotion = 'false';
  const meterBars = Array.from({ length: METER_BARS }, () => {
    const bar = element('span', 'studio-vn-bar');
    bar.style.setProperty('--level', '0');
    meter.append(bar);
    return bar;
  });

  display.append(displayTop, timeRow, meter);

  /* Tactile sculpted central Record / Stop well */
  const transportBay = element('div', 'studio-vn-transport-bay');
  const transportRing = element('div', 'studio-vn-ring');
  const record = element('button', 'studio-vn-record');
  record.type = 'button';
  record.disabled = true;
  const recordCore = element('span', 'studio-vn-core');
  recordCore.setAttribute('aria-hidden', 'true');
  const recordLabel = element('span', 'studio-vn-record-label', 'Start opname');
  record.append(recordCore, recordLabel);
  transportRing.append(record);

  const abortBtn = button('Opname afbreken', 'studio-vn-abort');
  abortBtn.hidden = true;
  transportBay.append(transportRing, abortBtn);

  stage.append(display, transportBay);

  const tags = element('div', 'studio-vn-tags');
  tags.setAttribute('role', 'group');
  tags.setAttribute('aria-label', 'Categorie van opname');
  const tagControls = TAGS.map((tag, index) => {
    const item = button(tag, 'studio-vn-tag');
    item.setAttribute('aria-pressed', String(index === 0));
    listen(item, 'click', () => {
      selectedTag = tag;
      for (const choice of tagControls) choice.setAttribute('aria-pressed', String(choice === item));
    });
    tags.append(item);
    return item;
  });

  const fields = element('div', 'studio-vn-fields');
  const label = element('label', 'studio-vn-title-label', 'Titel (optioneel)');
  const title = element('input', 'studio-vn-title');
  title.type = 'text';
  title.maxLength = 100;
  title.placeholder = 'Bijv. Refrein idee';
  label.append(title);

  const noteLabel = element('label', 'studio-vn-note-label', 'Notitie (optioneel)');
  const noteInput = element('input', 'studio-vn-note-input');
  noteInput.type = 'text';
  noteInput.maxLength = 240;
  noteInput.placeholder = 'Bijv. 128 BPM · Am · brug inzetten';
  noteLabel.append(noteInput);
  fields.append(label, noteLabel);

  const feedback = element('p', 'studio-vn-status', 'VoiceNotes laden…');
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');

  deck.append(head, stage, tags, fields, feedback);

  const libraryBar = element('div', 'studio-vn-library-bar');
  libraryBar.hidden = true;
  const summary = element('p', 'studio-vn-summary');
  const filters = element('div', 'studio-vn-filters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Filter opnames op categorie');
  libraryBar.append(summary, filters);

  const list = element('ul', 'studio-vn-list');
  list.setAttribute('aria-label', 'Opgeslagen VoiceNotes');

  const emptyBox = element('div', 'studio-vn-empty-box');
  emptyBox.hidden = true;
  const emptyTitle = element('p', 'studio-vn-empty', 'Nog geen opnames.');
  const emptyHint = element('p', 'studio-vn-empty-hint', 'Kies een categorie en druk op Start opname om je microfoon te gebruiken. Je opnames worden alleen lokaal bewaard.');
  emptyBox.append(svgIcon('wave'), emptyTitle, emptyHint);

  panel.append(deck, libraryBar, list, emptyBox);
  root.replaceChildren(panel);

  const resetMeter = () => {
    meter.dataset.live = 'false';
    meter.dataset.reducedMotion = 'false';
    signalLamp.dataset.signal = 'idle';
    signalText.textContent = SIGNAL_LABELS.idle;
    for (const bar of meterBars) bar.style.setProperty('--level', '0');
  };

  const applyMeterFrame = (samples, reduced) => {
    const { signal, bars } = computeSignalLevels(samples, METER_BARS);
    signalLamp.dataset.signal = signal;
    signalText.textContent = SIGNAL_LABELS[signal] || SIGNAL_LABELS.silent;
    for (let i = 0; i < meterBars.length; i++) {
      // Under reduced motion, show a calm stepped level without rapid wave motion
      const value = reduced ? (signal === 'hot' ? 0.72 : signal === 'active' ? 0.36 : 0) : bars[i];
      meterBars[i].style.setProperty('--level', String(value));
    }
  };

  const attachLiveMeter = session => {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx || !session?.stream) {
      meter.dataset.live = 'false';
      signalLamp.dataset.signal = 'unavailable';
      signalText.textContent = SIGNAL_LABELS.unavailable;
      return;
    }
    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(session.stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      session.audioCtx = ctx;
      session.source = source;
      session.analyser = analyser;

      const buffer = new Uint8Array(analyser.fftSize);
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      meter.dataset.live = 'true';
      meter.dataset.reducedMotion = String(reduced);

      const sampleOnce = () => {
        if (closed || recording !== session || state !== 'recording') return;
        analyser.getByteTimeDomainData(buffer);
        applyMeterFrame(buffer, reduced);
      };

      if (reduced) {
        sampleOnce();
        session.meterInterval = setInterval(sampleOnce, 350);
      } else {
        const tick = () => {
          if (closed || recording !== session || state !== 'recording') return;
          sampleOnce();
          session.rafId = requestAnimationFrame(tick);
        };
        session.rafId = requestAnimationFrame(tick);
      }
    } catch {
      meter.dataset.live = 'false';
      signalLamp.dataset.signal = 'unavailable';
      signalText.textContent = SIGNAL_LABELS.unavailable;
    }
  };

  const detachLiveMeter = session => {
    if (!session) return;
    if (session.rafId) {
      cancelAnimationFrame(session.rafId);
      session.rafId = null;
    }
    if (session.meterInterval) {
      clearInterval(session.meterInterval);
      session.meterInterval = null;
    }
    try { session.source?.disconnect(); } catch { /* ignore */ }
    try { session.analyser?.disconnect(); } catch { /* ignore */ }
    session.source = null;
    session.analyser = null;
    if (session.audioCtx) {
      const ctx = session.audioCtx;
      session.audioCtx = null;
      if (ctx.state !== 'closed') void ctx.close?.().catch(() => {});
    }
    if (!closed) resetMeter();
  };

  const setStatus = (message, kind = 'info') => {
    if (closed) return;
    feedback.textContent = message;
    feedback.dataset.kind = kind;
    if (kind === 'error' && state === 'idle') {
      panel.dataset.state = 'error';
      stateText.textContent = STATE_LABELS.error;
    }
  };

  const changeState = (next) => {
    const changed = (state === 'recording') !== (next === 'recording');
    state = next;
    if (closed) return;
    if (changed) onRecordingChange?.(next === 'recording');
    const unavailable = !db || !supported;
    const visualState = unavailable && next === 'idle' ? 'error' : next;
    panel.dataset.state = visualState;
    stateText.textContent = STATE_LABELS[visualState] || STATE_LABELS.idle;
    const busy = next === 'starting' || next === 'saving';
    record.disabled = unavailable || busy;
    recordLabel.textContent = ({ starting: 'Microfoon openen…', recording: 'Stop opname', saving: 'Opslaan…' })[next] || 'Start opname';
    record.dataset.recording = String(next === 'recording');
    abortBtn.hidden = next !== 'recording';
    abortBtn.disabled = next !== 'recording';
    for (const choice of tagControls) choice.disabled = next !== 'idle';
    title.disabled = next !== 'idle';
    noteInput.disabled = next !== 'idle';
    if (next === 'idle') {
      timer.textContent = '00:00';
      onTick?.('00:00');
      resetMeter();
    }
  };

  const goodbye = session => {
    if (session?.interval) clearInterval(session.interval);
    detachLiveMeter(session);
    if (session?.trackEndedCleanup) {
      session.trackEndedCleanup();
      session.trackEndedCleanup = null;
    }
    stopStream(session?.stream);
    if (session) session.interval = null;
  };

  const reportCount = () => { if (!closed && typeof onCount === 'function') onCount(memos.length); };

  function renderFilters() {
    filters.replaceChildren();
    if (memos.length < 2) return;
    const choices = ['Alle', ...TAGS.filter(tag => memos.some(m => m.tag === tag))];
    if (!choices.includes(activeFilter)) activeFilter = 'Alle';
    if (choices.length <= 2) return;
    for (const choice of choices) {
      const chip = button(choice, 'studio-vn-filter');
      chip.setAttribute('aria-pressed', String(choice === activeFilter));
      chip.addEventListener('click', () => {
        activeFilter = choice;
        render();
      }, { signal: events.signal });
      filters.append(chip);
    }
  }

  function render() {
    if (closed) return;
    list.replaceChildren();
    cleanURLs();
    const totalBytes = memos.reduce((acc, m) => acc + (m.blob?.size || 0), 0);
    libraryBar.hidden = memos.length === 0;
    if (memos.length > 0) {
      summary.textContent = `${memos.length} ${memos.length === 1 ? 'opname' : 'opnames'} · ${formatVoiceSize(totalBytes)} lokaal opgeslagen`;
      renderFilters();
    }
    const visible = activeFilter === 'Alle' ? memos : memos.filter(m => m.tag === activeFilter);
    emptyBox.hidden = memos.length !== 0;

    for (const memo of visible) {
      const item = element('li', 'studio-vn-item');
      const detail = element('div', 'studio-vn-detail');
      const meta = element('p', 'studio-vn-meta');
      meta.append(
        element('span', 'studio-vn-badge', memo.tag),
        element('span', 'studio-vn-duration', formatVoiceDuration(memo.duration)),
        element('span', 'studio-vn-size', formatVoiceSize(memo.blob?.size || 0)),
        element('time', 'studio-vn-date', dateLabel.format(memo.createdAt)),
      );
      meta.lastElementChild.dateTime = new Date(memo.createdAt).toISOString();
      detail.append(element('strong', 'studio-vn-name', memo.title));
      if (typeof memo.note === 'string' && memo.note.trim()) {
        detail.append(element('p', 'studio-vn-memo-note', memo.note.trim()));
      }
      detail.append(meta);
      const actions = element('div', 'studio-vn-actions');
      item.append(detail, actions);
      const url = URL.createObjectURL(memo.blob);
      urls.set(memo.id, url);
      const audio = element('audio', 'studio-vn-audio');
      audio.src = url;
      audio.preload = 'none';
      audio.controls = true;
      audio.setAttribute('aria-label', 'Beluister ' + memo.title);
      const download = element('a', 'studio-vn-download');
      download.href = url;
      download.download = suitableName(memo.title) + '.' + voiceFileExtension(memo.blob.type);
      download.setAttribute('aria-label', 'Download ' + memo.title);
      download.append(svgIcon('download'), element('span', '', 'Download'));
      actions.append(audio, download);
      if (pendingDelete === memo.id) {
        const remove = button(deleting ? 'Verwijderen…' : 'Ja, verwijderen', 'studio-vn-delete');
        remove.disabled = deleting;
        const cancel = button('Annuleren', 'studio-vn-cancel');
        cancel.disabled = deleting;
        remove.dataset.action = 'confirm';
        cancel.dataset.action = 'cancel';
        actions.append(remove, cancel);
      } else {
        const remove = button('Verwijder', 'studio-vn-delete');
        remove.dataset.memo = memo.id;
        remove.setAttribute('aria-label', 'Verwijder ' + memo.title);
        remove.dataset.action = 'delete';
        remove.disabled = deleting;
        actions.append(remove);
      }
      item.dataset.memoId = memo.id;
      list.append(item);
    }
  }

  async function deleteMemo(id) {
    if (closed || deleting || pendingDelete !== id) return;
    deleting = true;
    render();
    let deleted = false;
    try {
      await transaction(db, 'readwrite', store => store.delete([uid, id]));
      if (closed) return;
      memos = memos.filter(memo => memo.id !== id);
      pendingDelete = null;
      deleted = true;
      setStatus('VoiceNote verwijderd.');
      reportCount();
    } catch {
      setStatus('Verwijderen is niet gelukt. Je opname is niet gewist.', 'error');
    } finally {
      deleting = false;
      if (!closed) {
        render();
        (deleted ? record : list.querySelector('.studio-vn-cancel'))?.focus();
      }
    }
  }

  async function finish(session) {
    if (closed || recording !== session || session.finishing) return;
    session.finishing = true;
    goodbye(session);
    if (session.aborted) {
      recording = null;
      changeState('idle');
      setStatus('Opname afgebroken. Er is niets opgeslagen.');
      return;
    }
    changeState('saving');
    try {
      if (session.error) throw session.error;
      const duration = Math.max(1000, (session.stoppedAt || performance.now()) - session.startedAt);
      const mimeType = session.chunks[0]?.type || session.recorder.mimeType;
      const blob = new Blob(session.chunks, { type: mimeType });
      if (!blob.size) throw new DOMException('Empty recording', 'DataError');
      if (blob.size > MAX_SIZE) throw new DOMException('Recording too large', 'QuotaExceededError');
      const memo = {
        uid,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        duration,
        tag: session.tag,
        blob,
        title: session.title || session.tag + ' · ' + dateLabel.format(Date.now()),
        note: session.note || '',
      };
      await transaction(db, 'readwrite', store => store.add(memo));
      if (closed) return;
      memos = [memo, ...memos];
      activeFilter = 'Alle';
      title.value = '';
      noteInput.value = '';
      render();
      reportCount();
      setStatus(
        session.maxed ? 'Opname gestopt bij de maximale duur en opgeslagen op dit apparaat.'
          : session.disconnected ? 'Microfoonverbinding verbroken. De opgenomen audio is opgeslagen op dit apparaat.'
          : 'Opname opgeslagen op dit apparaat.',
        'success',
      );
    } catch (error) {
      setStatus(error?.name === 'DataError' ? 'Geen audio ontvangen. Er is geen opname opgeslagen.'
        : error?.name === 'QuotaExceededError' ? 'De opname past niet in de beschikbare lokale opslag.'
        : 'De opname is niet opgeslagen. Controleer de microfoon en beschikbare opslag.', 'error');
    } finally {
      if (recording === session) recording = null;
      if (!closed) changeState('idle');
    }
  }

  function stop(session, { maxed = false, aborted = false, disconnected = false } = {}) {
    if (closed || !session || recording !== session || state !== 'recording') return;
    session.stoppedAt = performance.now();
    session.maxed = maxed;
    session.aborted = aborted;
    session.disconnected = disconnected;
    clearInterval(session.interval);
    detachLiveMeter(session);
    changeState('saving');
    try {
      if (session.recorder && session.recorder.state !== 'inactive') {
        session.recorder.stop();
      } else {
        void finish(session);
      }
    } catch (error) {
      session.error = error;
      void finish(session);
    }
  }

  async function start() {
    if (closed || state !== 'idle' || !db || !supported) return;
    changeState('starting');
    setStatus('Wachten op toegang tot de microfoon…');
    const session = { chunks: [], tag: selectedTag, title: title.value.trim(), note: noteInput.value.trim() };
    recording = session;
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (closed || recording !== session) { goodbye(session); return; }
      const audioTrack = session.stream.getAudioTracks()[0];
      if (audioTrack) {
        const onEnded = () => {
          if (state === 'recording' && recording === session) {
            stop(session, { disconnected: true });
          }
        };
        audioTrack.addEventListener('ended', onEnded, { once: true });
        session.trackEndedCleanup = () => audioTrack.removeEventListener('ended', onEnded);
      }
      const media = createRecorder(session.stream);
      session.recorder = media;
      media.ondataavailable = ({ data }) => { if (data?.size) session.chunks.push(data); };
      media.onstop = () => { void finish(session); };
      media.onerror = event => {
        session.error = event.error || new Error('Afgebroken opname');
        if (state === 'recording') stop(session);
        else void finish(session);
      };
      session.startedAt = performance.now();
      media.start(1000);
      changeState('recording');
      attachLiveMeter(session);
      setStatus('Opname bezig. Maximaal 5 minuten.', 'recording');
      session.interval = setInterval(() => {
        const elapsed = performance.now() - session.startedAt;
        const formatted = formatVoiceDuration(Math.min(elapsed, MAX_DURATION_MS));
        timer.textContent = formatted;
        onTick?.(formatted);
        if (elapsed >= MAX_DURATION_MS) stop(session, { maxed: true });
      }, 250);
    } catch (error) {
      goodbye(session);
      if (closed || recording !== session) return;
      recording = null;
      changeState('idle');
      setStatus(recordingError(error), 'error');
    }
  }

  listen(list, 'click', event => {
    const target = event.target.closest('button[data-action]');
    const id = target?.closest('[data-memo-id]')?.dataset.memoId;
    if (!id || deleting) return;
    if (target.dataset.action === 'confirm') void deleteMemo(id);
    if (target.dataset.action === 'delete') {
      pendingDelete = id;
      render();
      list.querySelector('.studio-vn-cancel')?.focus();
    }
    if (target.dataset.action === 'cancel') {
      pendingDelete = null;
      render();
      [...list.querySelectorAll('[data-memo]')].find(item => item.dataset.memo === id)?.focus();
    }
  });

  listen(record, 'click', () => {
    if (state === 'recording') stop(recording);
    else void start();
  });

  listen(abortBtn, 'click', () => {
    if (state === 'recording') stop(recording, { aborted: true });
  });

  listen(window, 'pagehide', () => {
    if (recording) {
      if (recording.recorder && recording.recorder.state !== 'inactive') {
        recording.recorder.onstop = recording.recorder.ondataavailable = recording.recorder.onerror = null;
        try { recording.recorder.stop(); } catch { /* ignore */ }
      }
      goodbye(recording);
    }
  });

  void storage().then(async connection => {
    if (closed) { connection.close(); return; }
    db = connection;
    db.onversionchange = () => {
      connection.close();
      db = null;
      changeState(state);
      setStatus('De opslag is gewijzigd. Vernieuw de pagina.', 'error');
    };
    const stored = await transaction(db, 'readonly', store => store.index('byUid').getAll(uid));
    if (closed) return;
    memos = stored.sort((a, b) => b.createdAt - a.createdAt);
    render();
    reportCount();
    changeState('idle');
    setStatus(supported ? 'Klaar om op te nemen.' : 'Opnemen wordt in deze browser niet ondersteund.', supported ? 'info' : 'error');
  }).catch(() => {
    if (closed) return;
    db?.close();
    db = null;
    changeState('idle');
    setStatus('Lokale opslag is niet beschikbaar. Je kunt hier geen VoiceNotes opslaan.', 'error');
  });

  function unmountVoiceNotes() {
    if (closed) return;
    if (state === 'recording') onRecordingChange?.(false);
    closed = true;
    events.abort();
    if (recording?.recorder && recording.recorder.state !== 'inactive') {
      recording.recorder.onstop = recording.recorder.ondataavailable = recording.recorder.onerror = null;
      try { recording.recorder.stop(); } catch { /* stopping tracks also tears down the stream */ }
    }
    goodbye(recording);
    recording = null;
    cleanURLs();
    db?.close();
    db = null;
    panel.remove();
  }

  unmountVoiceNotes.stopRecording = () => {
    if (state === 'recording' && recording) stop(recording);
  };
  unmountVoiceNotes.isRecording = () => state === 'recording' || state === 'starting';

  return unmountVoiceNotes;
}
