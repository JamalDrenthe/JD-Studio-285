const studio = 'https://studio.jamaldrenthe.com/';

const modules = {
  production: ['Production', 'Werk met stems, beats en arrangementen.', studio + '?production', 'launch', 'amber'],
  vocal: ['Vocal Studio', 'Open de opnamecabine, je takes en plug-ins.', studio, 'mic', 'rose'],
  voicenote: ['VoiceNote', 'Leg een melodie of idee meteen vast.', '#voicenote', 'wave', 'mint'],
  notities: ['Notities', 'Schrijf lyrics en sessieaantekeningen.', '#notities', 'notes', 'amber'],
  netwerk: ['Feed', 'Open het bestaande artiestennetwerk.', '#netwerk', 'network', 'violet'],
  overzicht: ['Dashboard', 'Bekijk je projecten, presets en abonnement.', '#overzicht', 'grid', 'amber'],
  muziekdrive: ['Muziekdrive', 'Orden je tracks, mappen en informatie.', '#muziekdrive', 'folder', 'mint'],
};

const utilityLinks = [
  ['projecten', 'Projecten', 'Vocal sessies in de cloud', '#projecten', 'launch'],
  ['presets', 'Presets', 'Vocal & mix presets', '#presets', 'presets'],
  ['abonnement', 'Abonnement', 'Pakket & geldigheid', '#abonnement', 'billing'],
  ['instellingen', 'Instellingen', 'Privé accountprofiel', '#instellingen', 'settings'],
  ['beveiliging', 'Beveiliging', 'Aanmelding & e-mail', '#beveiliging', 'security'],
  ['support', 'Support', 'Contact met Studio 285', '#support', 'support'],
];

const ownerUtilityLink = ['beheer', 'Beheer', 'Leden, toegang & historie', '#beheer', 'admin'];

const profiles = {
  handheld: ['Handheld Console', 'Snel iets opnemen, opschrijven of bekijken.', ['voicenote', 'notities', 'netwerk']],
  booth: ['Booth Console', 'Je opnamecabine, notities en sessies bij de hand.', ['vocal', 'notities', 'overzicht']],
  rig: ['Studio Rig', 'Direct naar Production, Vocal Studio en je dashboard.', ['production', 'vocal', 'overzicht']],
};

const drawings = {
  launch: 'M4 20V4m8 16V4m8 16V4M2 9h4m4 6h4m4-8h4',
  mic: 'M9 10V5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0Zm-3 0a6 6 0 0 0 12 0m-6 6v5m-4 0h8',
  wave: 'M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4',
  notes: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h8m-8 4h8m-8 4h5',
  network: 'M12 12a1 1 0 1 0 0 .01M8.5 8.5a5 5 0 0 0 0 7m7-7a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13m13-13a9.2 9.2 0 0 1 0 13',
  grid: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  presets: 'M12 5a7 7 0 1 0 7 7 7 7 0 0 0-7-7Zm0 7 3.5-3.5M12 2v2m0 16v2M2 12h2m16 0h2',
  billing: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm0 4h18M7 15h4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1l2-1.5-2-3.4-2.3.9a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.3 2.5a7.6 7.6 0 0 0-1.7 1l-2.3-.9-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2l-2 1.5 2 3.4 2.3-.9a7.6 7.6 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.6 7.6 0 0 0 1.7-1l2.3.9 2-3.4-2-1.5c.1-.3.1-.7.1-1Z',
  security: 'M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Zm-2.5 9.2 1.8 1.8 3.5-3.8',
  support: 'M12 21a9 9 0 1 0-9-9 9 9 0 0 0 9 9Zm0-5v.01M9.5 9.5a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2-2.5 3.2',
  admin: 'M12 3 4 7v5c0 5 3.4 8.6 8 9.8 4.6-1.2 8-4.8 8-9.8V7l-8-4Zm0 5v8m-4-4h8',
};

const ns = 'http://www.w3.org/2000/svg';
const timeFormat = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const noteDateFormat = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });

function icon(kind) {
  const svg = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  path.setAttribute('d', drawings[kind] || drawings.grid);
  svg.append(path);
  return svg;
}

function el(tag, cls = '', value = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value !== '') node.textContent = value;
  return node;
}

export function detectConsole(width) {
  return width < 768 ? 'handheld' : width < 1180 ? 'booth' : 'rig';
}

function buildCard(id) {
  const [name, copy, href, kind, tint] = modules[id];
  const a = el('a', 'os-module');
  a.href = href;
  a.dataset.module = id;
  a.dataset.tint = tint;
  const label = el('span', 'os-module-label');
  label.append(el('strong', '', name), el('span', 'os-module-copy', copy));
  const symbol = el('span', 'os-module-symbol');
  symbol.append(icon(kind));
  const arrow = el('span', 'os-module-arrow', href.startsWith('#') ? '→' : '↗');
  arrow.setAttribute('aria-hidden', 'true');
  a.append(symbol, label, arrow);
  return a;
}

function buildUtilityLink([id, title, subtitle, href, kind]) {
  const a = el('a', 'os-utility-link');
  a.href = href;
  a.dataset.utility = id;
  const badge = el('span', 'os-utility-icon');
  badge.append(icon(kind));
  const text = el('span', 'os-utility-text');
  text.append(el('strong', '', title), el('span', '', subtitle));
  a.append(badge, text);
  return a;
}

function writeLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function readLocal(key, fallback) {
  try {
    const x = localStorage.getItem(key);
    return x === null ? fallback : JSON.parse(x);
  } catch {
    return fallback;
  }
}

function micErrorMessage(error) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) {
    return 'Geen toegang tot de microfoon. Controleer de site-instellingen van je browser.';
  }
  if (['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError'].includes(error?.name)) {
    return 'Er is geen microfoon gevonden op dit apparaat.';
  }
  if (['NotReadableError', 'TrackStartError'].includes(error?.name)) {
    return 'De microfoon is bezet door een andere app. Sluit deze en test opnieuw.';
  }
  return 'Geen toegang tot de microfoon. Controleer je browserinstellingen.';
}

function mountNotes(root, uid) {
  const key = 'studio285:notes:v1:' + uid;
  const source = readLocal(key, []);
  let rows = Array.isArray(source)
    ? source.filter(x => x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.body === 'string').slice(0, 40)
    : [];
  let active = null;
  let dirty = false;
  let armedDeleteId = null;

  const wrap = el('div', 'os-notes-wrap');
  const form = el('form', 'os-notes-form');
  const bar = el('div', 'os-notes-bar');
  const countEl = el('span', 'os-notes-count');
  const dirtyBadge = el('span', 'os-notes-dirty', 'Opgeslagen op dit apparaat');
  bar.append(countEl, dirtyBadge);

  const title = el('input');
  const body = el('textarea');
  title.name = 'noteTitle';
  title.maxLength = 100;
  title.required = true;
  title.placeholder = 'Bijv. Refrein · 128 BPM';
  body.name = 'noteText';
  body.maxLength = 12000;
  body.rows = 8;
  body.placeholder = 'Schrijf je tekst, structuur of sessienotities…';

  const titleLabel = el('label', '', 'Titel');
  titleLabel.append(title);
  const bodyLabel = el('label', '', 'Tekst');
  bodyLabel.append(body);

  const actions = el('div', 'os-actions');
  const save = el('button', 'primary', 'Notitie opslaan');
  const fresh = el('button', 'action', 'Nieuwe notitie');
  const discard = el('button', 'action', 'Wijzigingen negeren');
  save.type = 'submit';
  fresh.type = 'button';
  discard.type = 'button';
  discard.hidden = true;
  actions.append(save, fresh, discard);

  form.append(bar, titleLabel, bodyLabel, actions);

  const status = el('p', 'os-inline-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const list = el('ul', 'os-notes-list');
  list.setAttribute('aria-label', 'Opgeslagen notities');

  const setStatus = (text, kind = 'info') => {
    status.textContent = text;
    if (text) status.dataset.kind = kind;
    else delete status.dataset.kind;
  };

  const syncDirtyUI = () => {
    dirtyBadge.dataset.dirty = String(dirty);
    dirtyBadge.textContent = dirty ? 'Niet opgeslagen' : 'Opgeslagen op dit apparaat';
    discard.hidden = !dirty;
  };

  const open = (row = null, focusField = true) => {
    active = row?.id ?? null;
    title.value = row?.title ?? '';
    body.value = row?.body ?? '';
    dirty = false;
    armedDeleteId = null;
    syncDirtyUI();
    setStatus('');
    render();
    if (focusField) title.focus();
  };

  function render() {
    countEl.textContent = `${rows.length} / 40 notities lokaal`;
    list.replaceChildren();
    if (!rows.length) {
      const emptyLi = el('li', 'os-notes-empty');
      emptyLi.append(
        el('strong', '', 'Nog geen notities op dit apparaat.'),
        el('span', '', 'Sla lyrics, bars of sessie-aantekeningen op. Ze blijven privé in deze browser per account.'),
      );
      list.append(emptyLi);
      return;
    }
    rows.forEach(row => {
      const li = el('li', 'os-notes-item');
      const isActive = active === row.id;
      li.dataset.active = String(isActive);

      const main = el('div', 'os-notes-main');
      const choose = el('button', 'action os-notes-open', row.title);
      choose.type = 'button';
      if (isActive) choose.setAttribute('aria-current', 'true');
      choose.onclick = () => {
        if (dirty) {
          setStatus('Sla je huidige notitie eerst op of kies Wijzigingen negeren.', 'error');
          return;
        }
        open(row);
      };
      main.append(choose);
      if (typeof row.updatedAt === 'number' && Number.isFinite(row.updatedAt)) {
        main.append(el('span', 'os-notes-meta', 'Bewerkt op ' + noteDateFormat.format(row.updatedAt)));
      }

      const itemActions = el('div', 'os-notes-item-actions');
      if (armedDeleteId === row.id) {
        const confirmBtn = el('button', 'studio-vn-delete', 'Bevestig verwijderen');
        const cancelBtn = el('button', 'action', 'Annuleren');
        confirmBtn.type = cancelBtn.type = 'button';
        confirmBtn.onclick = () => {
          if (active === row.id && dirty) {
            setStatus('Sla je huidige notitie eerst op of kies Wijzigingen negeren.', 'error');
            return;
          }
          try {
            const next = rows.filter(x => x.id !== row.id);
            writeLocal(key, next);
            rows = next;
            armedDeleteId = null;
            if (active === row.id) open(null, false);
            else render();
            setStatus('Notitie verwijderd.', 'ok');
            title.focus();
          } catch {
            setStatus('Verwijderen is niet gelukt.', 'error');
          }
        };
        cancelBtn.onclick = () => {
          armedDeleteId = null;
          render();
        };
        itemActions.append(confirmBtn, cancelBtn);
      } else {
        const remove = el('button', 'action', 'Verwijderen');
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Verwijder ' + row.title);
        remove.onclick = () => {
          armedDeleteId = row.id;
          render();
          li.querySelector('.studio-vn-delete')?.focus();
        };
        itemActions.append(remove);
      }

      li.append(main, itemActions);
      list.append(li);
    });
  }

  form.oninput = () => {
    dirty = true;
    syncDirtyUI();
  };

  form.onsubmit = e => {
    e.preventDefault();
    const name = title.value.trim();
    if (!name) {
      setStatus('Geef je notitie een titel.', 'error');
      title.focus();
      return;
    }
    if (!active && rows.length >= 40) {
      setStatus('Je hebt 40 notities. Verwijder er één om verder te gaan.', 'error');
      return;
    }
    const id = active ?? globalThis.crypto.randomUUID();
    const row = { id, title: name, body: body.value, updatedAt: Date.now() };
    const next = [row, ...rows.filter(x => x.id !== id)];
    try {
      writeLocal(key, next);
      rows = next;
      active = id;
      dirty = false;
      armedDeleteId = null;
      syncDirtyUI();
      render();
      setStatus('Notitie opgeslagen op dit apparaat.', 'ok');
    } catch {
      setStatus('Opslaan is niet gelukt. De tekst staat nog in het veld.', 'error');
    }
  };

  fresh.onclick = () => {
    if (dirty) {
      setStatus('Sla je huidige notitie eerst op of kies Wijzigingen negeren.', 'error');
      return;
    }
    open();
  };

  discard.onclick = () => {
    const current = rows.find(x => x.id === active) || null;
    open(current, true);
    setStatus('Niet-opgeslagen wijzigingen genegeerd.');
  };

  wrap.append(form, status, list);
  root.replaceChildren(wrap);
  syncDirtyUI();
  render();

  return () => {
    rows = [];
    active = null;
    dirty = false;
    root.replaceChildren();
  };
}

export function mountStudioOS(root, { uid }) {
  const by = id => root.querySelector('#' + id);
  const consoleEl = by('os-console');
  const primary = by('os-primary');
  const secondary = by('os-secondary');
  const accountLinks = by('os-account-links');
  const status = by('os-scan-status');
  const scan = by('os-scan');
  const mic = by('os-mic-check');
  const audio = by('os-audio');
  const audioCell = by('os-audio-cell');
  const statusLed = by('os-status-led');
  const modeBadge = by('os-mode-badge');
  const scanTime = by('os-scan-time');
  const vn = by('os-vn-root');
  const recordNotice = by('os-recording-notice');
  const recordTime = by('os-recording-time');
  const recordStop = by('os-recording-stop');

  const modeKey = 'studio285:console:v1:' + uid;
  const modes = [...root.querySelectorAll('[data-os-mode]')];
  const dock = [...root.querySelectorAll('[data-os-dock]')];
  const vnSidebarLink = root.querySelector('#account-nav [data-tab="voicenote"]');
  const vnDockLink = root.querySelector('[data-os-dock="voicenote"]');

  let mode = readLocal(modeKey, 'auto');
  let profileId = '';
  let active = true;
  let vnDispose = null;
  let vnLoading = false;
  let selected = '';
  let recording = false;
  let isOwner = false;
  let scanStream = null;

  if (!['auto', ...Object.keys(profiles)].includes(mode)) mode = 'auto';

  const notesDispose = mountNotes(by('os-notes-root'), uid);

  const audioSupported = !!navigator.mediaDevices?.getUserMedia;
  const recorderSupported = typeof MediaRecorder !== 'undefined';
  const idbSupported = typeof indexedDB !== 'undefined';

  audio.textContent = audioSupported ? 'Nog niet getest' : 'Niet beschikbaar';
  audioCell.dataset.state = audioSupported ? 'idle' : 'error';

  const setScanStatus = (text, kind = 'info') => {
    status.textContent = text;
    if (text) status.dataset.kind = kind;
    else delete status.dataset.kind;
  };

  const renderUtilities = () => {
    if (!accountLinks) return;
    const items = isOwner ? [...utilityLinks, ownerUtilityLink] : utilityLinks;
    accountLinks.replaceChildren(...items.map(buildUtilityLink));
  };

  const updateNotice = () => {
    recordNotice.hidden = !recording || selected === 'voicenote';
    vnSidebarLink?.toggleAttribute('data-recording', recording);
    if (vnSidebarLink) vnSidebarLink.dataset.recording = String(recording);
    if (vnDockLink) vnDockLink.dataset.recording = String(recording);
  };

  function detectInputLabel() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const anyFine = matchMedia('(any-pointer: fine)').matches;
    const anyCoarse = matchMedia('(any-pointer: coarse)').matches;
    if (coarse && anyFine) return 'Touch + muis';
    if (coarse || (anyCoarse && !anyFine)) return 'Touch';
    return 'Muis en toetsenbord';
  }

  function measure() {
    const w = innerWidth;
    const h = innerHeight;
    const id = mode === 'auto' ? detectConsole(w) : mode;
    const [label, copy, featured] = profiles[id];
    by('os-viewport').textContent = w + ' × ' + h + ' px';
    by('os-orientation').textContent = (h >= w ? 'Staand' : 'Liggend') + ' · ' + Number((devicePixelRatio || 1).toFixed(1)) + '×';
    by('os-input').textContent = detectInputLabel();
    modes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.osMode === mode)));
    if (modeBadge) {
      modeBadge.textContent = mode === 'auto' ? 'Auto' : 'Handmatig';
      modeBadge.dataset.manual = String(mode !== 'auto');
    }
    if (consoleEl) consoleEl.dataset.profile = id;
    if (id === profileId) return;
    const focused = document.activeElement?.dataset?.module;
    by('os-console-id').textContent = label;
    by('os-console-advice').textContent = copy;
    by('os-recommended-for').textContent = '· ' + label;
    primary.replaceChildren(...featured.map(buildCard));
    secondary.replaceChildren(...Object.keys(modules).filter(x => !featured.includes(x)).map(buildCard));
    if (focused) root.querySelector('[data-module="' + focused + '"]')?.focus({ preventScroll: true });
    profileId = id;
  }

  const choose = e => {
    mode = e.currentTarget.dataset.osMode;
    try { writeLocal(modeKey, mode); } catch { /* ignore quota errors */ }
    measure();
  };

  const rescan = () => {
    measure();
    const stamp = timeFormat.format(Date.now());
    if (scanTime) scanTime.textContent = 'Scan ' + stamp;
    const caps = [
      audioSupported && recorderSupported ? 'VoiceNote-opname ondersteund' : 'Geen browser-opname beschikbaar',
      idbSupported ? 'lokale opslag beschikbaar' : 'lokale opslag niet beschikbaar',
    ].join(', ');
    setScanStatus(`Console opnieuw gemeten (${stamp}) · ${caps}. Microfoon wordt pas getest na klikken op Test microfoon.`, 'ok');
    if (statusLed) statusLed.dataset.state = 'mint';
  };

  const checkMic = async () => {
    if (!audioSupported) {
      audio.textContent = 'Niet beschikbaar';
      audioCell.dataset.state = 'error';
      if (statusLed) statusLed.dataset.state = 'error';
      setScanStatus('Deze browser biedt geen microfoontoegang.', 'error');
      return;
    }
    mic.disabled = true;
    audioCell.dataset.state = 'testing';
    if (statusLed) statusLed.dataset.state = 'amber';
    setScanStatus('Wachten op microfoontoestemming…');
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const settings = scanStream.getAudioTracks()[0]?.getSettings?.() || {};
      const rate = settings.sampleRate;
      const channels = settings.channelCount;
      if (active) {
        const rateText = Number.isFinite(rate) ? (rate / 1000).toLocaleString('nl-NL') + ' kHz' : 'Ingang beschikbaar';
        const channelText = Number.isFinite(channels) ? ` · ${channels} ${channels === 1 ? 'kanaal' : 'kanalen'}` : '';
        audio.textContent = rateText + channelText;
        audioCell.dataset.state = 'ok';
        if (statusLed) statusLed.dataset.state = 'mint';
        setScanStatus('Microfooningang beschikbaar. De test neemt niets op en bewaart geen audio.', 'ok');
      }
    } catch (error) {
      if (active) {
        audio.textContent = 'Niet beschikbaar';
        audioCell.dataset.state = 'error';
        if (statusLed) statusLed.dataset.state = 'error';
        setScanStatus(micErrorMessage(error), 'error');
      }
    } finally {
      scanStream?.getTracks().forEach(t => {
        try { t.stop(); } catch { /* ignore */ }
      });
      scanStream = null;
      if (active) mic.disabled = false;
    }
  };

  const handleNoticeStop = () => {
    vnDispose?.stopRecording?.();
  };

  modes.forEach(b => b.addEventListener('click', choose));
  scan.addEventListener('click', rescan);
  mic.addEventListener('click', checkMic);
  recordStop?.addEventListener('click', handleNoticeStop);
  addEventListener('resize', measure);

  renderUtilities();
  measure();

  return {
    isRecording() {
      return Boolean(recording || vnDispose?.isRecording?.());
    },
    setOwner(value) {
      isOwner = Boolean(value);
      renderUtilities();
    },
    select(tab) {
      selected = tab;
      updateNotice();
      dock.forEach(a => (a.dataset.osDock === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
      if (tab !== 'voicenote') return;
      if (vnDispose || vnLoading) return;
      vnLoading = true;
      import('./studio-voicenotes.mjs').then(({ mountVoiceNotes }) => {
        if (active && selected === 'voicenote') {
          vnDispose = mountVoiceNotes(vn, {
            uid,
            onRecordingChange: value => {
              recording = value;
              updateNotice();
            },
            onTick: formatted => {
              if (recordTime) recordTime.textContent = formatted;
            },
          });
        }
      }).catch(() => {
        if (active && selected === 'voicenote') {
          vn.textContent = 'VoiceNote kon niet laden. Vernieuw de pagina.';
        }
      }).finally(() => {
        vnLoading = false;
      });
    },
    dispose() {
      const wasRecording = Boolean(recording || vnDispose?.isRecording?.());
      active = false;
      recording = false;
      vnDispose?.();
      vnDispose = null;
      recordNotice.hidden = true;
      if (recordTime) recordTime.textContent = '00:00';
      if (vnSidebarLink) vnSidebarLink.dataset.recording = 'false';
      if (vnDockLink) vnDockLink.dataset.recording = 'false';
      notesDispose();
      vn.replaceChildren();
      primary.replaceChildren();
      secondary.replaceChildren();
      accountLinks?.replaceChildren();
      scanStream?.getTracks().forEach(t => {
        try { t.stop(); } catch { /* ignore */ }
      });
      scanStream = null;
      removeEventListener('resize', measure);
      modes.forEach(b => b.removeEventListener('click', choose));
      scan.removeEventListener('click', rescan);
      mic.removeEventListener('click', checkMic);
      recordStop?.removeEventListener('click', handleNoticeStop);
      mic.disabled = false;
      setScanStatus('');
      if (scanTime) scanTime.textContent = 'Actuele weergave';
      audio.textContent = 'Niet getest';
      audioCell.dataset.state = 'idle';
      return { wasRecording };
    },
  };
}
