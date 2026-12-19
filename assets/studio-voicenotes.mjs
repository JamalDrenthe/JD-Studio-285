const DATABASE = 'jd-studio-285-voice-notes';
const STORE = 'memos';
const TAGS = ['Hook idee', 'Beat / drum', 'Gesproken memo'];
const MAX_DURATION_MS = 5 * 60 * 1000;
const MAX_SIZE = 24 * 1024 * 1024;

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

export function formatVoiceDuration(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function voiceFileExtension(mime) {
  return ({ 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg',
    'audio/wav': 'wav', 'audio/webm': 'webm', 'video/mp4': 'mp4', 'video/webm': 'webm' })[mime?.toLowerCase().split(';')[0].trim()] || 'audio';
}

function storage() {
  return new Promise((resolve, reject) => {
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

const stopStream = stream => stream?.getTracks().forEach(track => track.stop());
const dateLabel = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
const suitableName = value => value.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 65) || 'VoiceNote';

function recordingError(error) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) return 'Geen toegang tot de microfoon. Controleer de site-instellingen van je browser.';
  if (['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError'].includes(error?.name)) return 'Er is geen beschikbare microfoon gevonden.';
  if (['NotReadableError', 'TrackStartError'].includes(error?.name)) return 'De microfoon is niet beschikbaar. Sluit andere opnameapps en probeer opnieuw.';
  return 'De opname kon niet worden gemaakt. Probeer het opnieuw.';
}

export function mountVoiceNotes(root, { uid, onCount, onRecordingChange } = {}) {
  if (!root || typeof uid !== 'string' || !uid) return () => {};
  let closed = false, db = null, recording = null, state = 'idle', memos = [], selectedTag = TAGS[0];
  let pendingDelete = null, deleting = false;
  const urls = new Map(), events = new AbortController();
  const listen = (target, type, listener) => target.addEventListener(type, listener, { signal: events.signal });
  const cleanURLs = () => { for (const url of urls.values()) URL.revokeObjectURL(url); urls.clear(); };
  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const panel = element('div', 'studio-vn-panel');
  const head = element('div', 'studio-vn-head');
  const intro = element('div');
  intro.append(element('h2', 'studio-vn-heading', 'VoiceNotes'),
    element('p', 'studio-vn-description', 'Leg een hook, beat of gesproken idee vast. Je opnames blijven in deze browser bij dit Studio account. Download belangrijke opnames als back-up.'));
  const timer = element('output', 'studio-vn-timer', '00:00');
  timer.setAttribute('aria-label', 'Opnametijd');
  timer.setAttribute('aria-live', 'off');
  head.append(intro, timer);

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
  const form = element('div', 'studio-vn-form');
  const label = element('label', 'studio-vn-title-label', 'Titel (optioneel)');
  const title = element('input', 'studio-vn-title');
  title.type = 'text';
  title.maxLength = 100;
  title.placeholder = 'Bijv. Refrein idee';
  label.append(title);
  const record = button('Start opname', 'studio-vn-record');
  record.disabled = true;
  form.append(label, record);
  const feedback = element('p', 'studio-vn-status', 'VoiceNotes laden…');
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  const list = element('ul', 'studio-vn-list');
  list.setAttribute('aria-label', 'Opgeslagen VoiceNotes');
  const empty = element('p', 'studio-vn-empty', 'Nog geen opnames.');
  empty.hidden = true;
  panel.append(head, tags, form, feedback, list, empty);
  root.replaceChildren(panel);

  const setStatus = (message, kind = 'info') => {
    if (closed) return;
    feedback.textContent = message;
    feedback.dataset.kind = kind;
  };
  const changeState = (next) => {
    const changed = (state === 'recording') !== (next === 'recording');
    state = next;
    if (closed) return;
    if (changed) onRecordingChange?.(next === 'recording');
    const busy = next === 'starting' || next === 'saving';
    record.disabled = !db || !supported || busy;
    record.textContent = ({ starting: 'Microfoon openen…', recording: 'Stop opname', saving: 'Opslaan…' })[next] || 'Start opname';
    record.dataset.recording = String(next === 'recording');
    for (const choice of tagControls) choice.disabled = next !== 'idle';
    title.disabled = next !== 'idle';
    if (next === 'idle') timer.textContent = '00:00';
  };
  const goodbye = session => {
    if (session?.interval) clearInterval(session.interval);
    stopStream(session?.stream);
    if (session) session.interval = null;
  };
  const reportCount = () => { if (!closed && typeof onCount === 'function') onCount(memos.length); };

  function render() {
    if (closed) return;
    list.replaceChildren();
    cleanURLs();
    empty.hidden = memos.length !== 0;
    for (const memo of memos) {
      const item = element('li', 'studio-vn-item');
      const detail = element('div', 'studio-vn-detail');
      const meta = element('p', 'studio-vn-meta');
      meta.append(element('span', 'studio-vn-badge', memo.tag),
        element('span', 'studio-vn-duration', formatVoiceDuration(memo.duration)),
        element('time', 'studio-vn-date', dateLabel.format(memo.createdAt)));
      meta.lastElementChild.dateTime = new Date(memo.createdAt).toISOString();
      detail.append(element('strong', 'studio-vn-name', memo.title), meta);
      const actions = element('div', 'studio-vn-actions');
      item.append(detail, actions);
      const url = URL.createObjectURL(memo.blob);
      urls.set(memo.id, url);
      const audio = element('audio', 'studio-vn-audio');
      audio.src = url;
      audio.preload = 'none';
      audio.controls = true;
      audio.setAttribute('aria-label', 'Beluister ' + memo.title);
      const download = element('a', 'studio-vn-download', 'Download');
      download.href = url;
      download.download = suitableName(memo.title) + '.' + voiceFileExtension(memo.blob.type);
      download.setAttribute('aria-label', 'Download ' + memo.title);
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
    changeState('saving');
    try {
      if (session.error) throw session.error;
      const duration = Math.max(1000, (session.stoppedAt || performance.now()) - session.startedAt);
      const mimeType = session.chunks[0]?.type || session.recorder.mimeType;
      const blob = new Blob(session.chunks, { type: mimeType });
      if (!blob.size) throw new DOMException('Empty recording', 'DataError');
      if (blob.size > MAX_SIZE) throw new DOMException('Recording too large', 'QuotaExceededError');
      const memo = {
        uid, id: crypto.randomUUID(), createdAt: Date.now(), duration, tag: session.tag, blob,
        title: session.title || session.tag + ' · ' + dateLabel.format(Date.now()),
      };
      await transaction(db, 'readwrite', store => store.add(memo));
      if (closed) return;
      memos = [memo, ...memos];
      title.value = '';
      render();
      reportCount();
      setStatus(session.maxed ? 'Opname gestopt bij de maximale duur en opgeslagen op dit apparaat.' : 'Opname opgeslagen op dit apparaat.', 'success');
    } catch (error) {
      setStatus(error?.name === 'DataError' ? 'Geen audio ontvangen. Er is geen opname opgeslagen.'
        : error?.name === 'QuotaExceededError' ? 'De opname past niet in de beschikbare lokale opslag.'
        : 'De opname is niet opgeslagen. Controleer de microfoon en beschikbare opslag.', 'error');
    } finally {
      if (recording === session) recording = null;
      if (!closed) changeState('idle');
    }
  }

  function stop(session, maxed = false) {
    if (closed || recording !== session || state !== 'recording') return;
    session.stoppedAt = performance.now();
    session.maxed = maxed;
    clearInterval(session.interval);
    changeState('saving');
    try {
      if (session.recorder.state !== 'inactive') session.recorder.stop();
    } catch (error) {
      session.error = error;
      void finish(session);
    }
  }

  async function start() {
    if (closed || state !== 'idle' || !db || !supported) return;
    changeState('starting');
    setStatus('Wachten op toegang tot de microfoon…');
    const session = { chunks: [], tag: selectedTag, title: title.value.trim() };
    recording = session;
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (closed || recording !== session) { goodbye(session); return; }
      const media = createRecorder(session.stream);
      session.recorder = media;
      media.ondataavailable = ({ data }) => { if (data?.size) session.chunks.push(data); };
      media.onstop = () => { void finish(session); };
      media.onerror = event => {
        session.error = event.error || new Error('Afgebroken opname');
        if (state === 'recording') stop(session);
      };
      session.startedAt = performance.now();
      media.start(1000);
      changeState('recording');
      setStatus('Opname bezig. Maximaal 5 minuten.');
      session.interval = setInterval(() => {
        const elapsed = performance.now() - session.startedAt;
        timer.textContent = formatVoiceDuration(Math.min(elapsed, MAX_DURATION_MS));
        if (elapsed >= MAX_DURATION_MS) stop(session, true);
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

  void storage().then(async connection => {
    if (closed) { connection.close(); return; }
    db = connection;
    db.onversionchange = () => { connection.close(); db = null; changeState(state); setStatus('De opslag is gewijzigd. Vernieuw de pagina.', 'error'); };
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

  return function unmountVoiceNotes() {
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
  };
}
