import { changeMusicDrive, musicTrail, readMusicDrive } from './music-drive-data.mjs';

const stageLabels = { idee: 'Idee', opname: 'Opname', mix: 'Mix', master: 'Master', uitgebracht: 'Uitgebracht' };

function node(tag, name, value) {
  const el = document.createElement(tag);
  if (name) el.className = name;
  if (value !== undefined) el.textContent = value;
  return el;
}
function button(label, action, name = '') {
  const el = node('button', name, label);
  el.type = 'button';
  el.addEventListener('click', action);
  return el;
}
function id() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
}
function field(form, label, name, value = '', options = {}) {
  const wrap = node('label', 'music-drive-field', label);
  const el = node(options.tag || 'input');
  el.name = name;
  if (options.rows) el.rows = options.rows;
  if (options.type) el.type = options.type;
  for (const attr of ['min', 'max', 'step', 'maxLength', 'required']) {
    if (options[attr] !== undefined) el[attr] = options[attr];
  }
  if (options.choices) for (const [val, name] of options.choices) {
    const opt = node('option', '', name);
    opt.value = val;
    el.append(opt);
  }
  el.value = value ?? '';
  wrap.append(el);
  form.append(wrap);
  return el;
}
function errorText(error) {
  if (error?.code === 'permission-denied' || error?.code === 'firestore/permission-denied') return 'Je account heeft geen toegang tot deze muziekbibliotheek.';
  if (/^(?:firestore\/)?(?:unavailable|deadline-exceeded)$/.test(error?.code ?? '')) return 'Firestore is niet bereikbaar. Controleer je verbinding.';
  if (error instanceof SyntaxError) return 'Je muziekbibliotheek kon niet veilig worden geopend.';
  return error?.code ? 'Deze wijziging kon niet worden bevestigd. Probeer opnieuw.' : error?.message || 'Onbekende fout.';
}

/**
 * Mount a single private workspace on either Studio origin.
 * Pass the current authenticated UID and the Firebase modular Firestore SDK for this db.
 * onChange receives current counts only; returns a cleanup function for account changes/unmount.
 */
export function mountMusicDrive(root, { db, uid, firestore: fb, canWrite = true, onChange = () => {} }) {
  root.replaceChildren();
  if (!uid) { root.append(node('p', 'music-drive-state', 'Log in om je muziekbibliotheek te openen.')); return { dispose: () => {}, setCanWrite: () => {} }; }
  if (!fb?.onSnapshot || !fb?.runTransaction) {
    root.append(node('p', 'music-drive-state', 'De live Firestore verbinding is niet beschikbaar.'));
    return { dispose: () => {}, setCanWrite: () => {} };
  }
  const ref = fb.doc(db, 'studioUsers', uid, 'musicDrive', 'library');
  let alive = true, loaded = false, online = false, allowedWrite = Boolean(canWrite), pending = false;
  const isWritable = () => online && allowedWrite;
  let parent = null, current = { revision: 0, items: [] }, editor, restore;
  const panel = node('section', 'music-drive');
  const header = node('div', 'music-drive-heading');
  const heading = node('div');
  heading.append(
    node('h2', '', 'Music Drive'),
    node('p', '', 'Je privémappen en muziekreferenties (metadata + optionele HTTPS-link). Ruwe audiobestanden worden hier niet geüpload; privégegevens blijven altijd alleen van jou.')
  );
  const status = node('p', 'music-drive-state', 'Muziekbibliotheek ophalen…');
  status.setAttribute('role', 'status');
  header.append(heading, status);
  const toolbar = node('div', 'music-drive-toolbar');
  const breadcrumbs = node('nav', 'music-drive-breadcrumbs');
  breadcrumbs.setAttribute('aria-label', 'Mappad');
  const filter = node('input', 'music-drive-search');
  filter.type = 'search';
  filter.placeholder = 'Zoek titel, artiest, map of notitie';
  filter.setAttribute('aria-label', 'Zoek in Music Drive');
  const newFolder = button('Nieuwe map', () => edit('folder'));
  const newTrack = button('Nieuwe muziekkaart', () => edit('track'), 'music-drive-primary');
  toolbar.append(filter, newFolder, newTrack);
  const list = node('div', 'music-drive-list');
  const editBox = node('div', 'music-drive-edit');
  panel.append(header, breadcrumbs, toolbar, editBox, list);
  root.append(panel);
  filter.addEventListener('input', render);

  function syncStatusText() {
    if (!loaded) return;
    status.removeAttribute('data-error');
    if (!online) status.textContent = 'Offline weergave · alleen lezen';
    else if (!allowedWrite) status.textContent = 'Alleen lezen · actief Studio abonnement vereist om te wijzigen';
    else status.textContent = 'Gesynchroniseerd';
  }
  function mutationError(error) {
    status.textContent = errorText(error);
    status.dataset.error = 'true';
  }
  async function change(action) {
    if (pending || !isWritable()) return false;
    pending = true;
    const active = editor;
    if (active) for (const control of active.elements) control.disabled = true;
    status.textContent = 'Wijziging opslaan…';
    status.removeAttribute('data-error');
    try {
      await fb.runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        const value = changeMusicDrive(readMusicDrive(snap.exists() ? snap.data() : null), action);
        tx.set(ref, { schema: value.schema, revision: value.revision, payload: value.payload, updatedAt: fb.serverTimestamp() });
      });
      if (alive) {
        clearEditor();
        status.textContent = 'Opgeslagen in je Studio account.';
      }
      return true;
    } catch (error) {
      if (alive) mutationError(error);
      return false;
    } finally {
      pending = false;
      if (active && active === editor) for (const control of active.elements) control.disabled = false;
      if (alive) render();
    }
  }

  function clearEditor() {
    editor = null;
    editBox.replaceChildren();
    if (restore instanceof HTMLElement && restore.isConnected) restore.focus();
    restore = null;
  }

  function edit(type, item) {
    if (!isWritable() || pending) return;
    if (editor) clearEditor();
    restore = document.activeElement;
    const baseRevision = current.revision;
    const form = node('form', 'music-drive-editor');
    editor = form;
    const title = type === 'folder' ? 'Map' : 'Muziekreferentie';
    form.append(node('h3', '', item ? title + ' bewerken' : title + ' toevoegen'));
    field(form, 'Naam', 'name', item?.name, { required: true, maxLength: 100 });
    const choices = [['', 'Music Drive'], ...current.items.filter(row => row.type === 'folder' &&
      (!item || !musicTrail(current.items, row.id).some(part => part.id === item.id))).map(row =>
      [row.id, musicTrail(current.items, row.id).map(part => part.name).join(' / ')])];
    field(form, 'Bewaar in map', 'parent', item ? item.parent : parent, { tag: 'select', choices });
    if (type === 'track') {
      field(form, 'Artiest', 'artist', item?.artist, { maxLength: 100 });
      field(form, 'Tempo (BPM)', 'bpm', item?.bpm, { type: 'number', min: 10, max: 522, step: '.01' });
      field(form, 'Toonsoort', 'key', item?.key, { maxLength: 24 });
      field(form, 'Genre', 'genre', item?.genre, { maxLength: 60 });
      field(form, 'Status', 'status', item?.status ?? 'idee', { tag: 'select', choices: Object.entries(stageLabels) });
      field(form, 'Geplande release', 'releaseDate', item?.releaseDate, { type: 'date' });
      field(form, 'ISRC', 'isrc', item?.isrc, { maxLength: 16 });
      field(form, 'Privélink (HTTPS-referentie, geen audioupload)', 'link', item?.link, { type: 'url', maxLength: 700 });
      field(form, 'Notities', 'notes', item?.notes, { tag: 'textarea', rows: 4, maxLength: 900 });
    }
    const controls = node('div', 'music-drive-actions');
    const save = node('button', 'music-drive-primary', 'Opslaan');
    save.type = 'submit';
    controls.append(save, button('Annuleren', clearEditor));
    form.append(controls);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const { parent, ...fields } = Object.fromEntries(new FormData(form));
      void change({ kind: item ? 'edit' : 'create', id: item?.id ?? id(), type, parent: parent || null, fields, expectedRevision: baseRevision });
    });
    editBox.replaceChildren(form);
    form.elements.namedItem('name')?.focus();
  }

  function navigate(folder) {
    if (pending) return;
    if (editor) clearEditor();
    parent = folder;
    filter.value = '';
    render();
  }

  function render() {
    if (parent && !current.items.some(row => row.id === parent && row.type === 'folder')) parent = null;
    breadcrumbs.replaceChildren(button('Music Drive', () => navigate(null)));
    for (const item of musicTrail(current.items, parent)) {
      breadcrumbs.append(node('span', 'music-drive-separator', '/'), button(item.name, () => navigate(item.id)));
    }
    breadcrumbs.lastElementChild?.setAttribute('aria-current', 'location');
    const writableNow = isWritable();
    newFolder.disabled = newTrack.disabled = !writableNow || pending;
    const query = filter.value.trim().toLocaleLowerCase('nl');
    const matching = current.items.filter(row => query
      ? [row.name, row.artist, row.notes, row.genre, row.isrc, row.key].filter(Boolean).join(' ').toLocaleLowerCase('nl').includes(query)
      : row.parent === parent);
    matching.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'nl'));
    list.replaceChildren();
    if (!matching.length) {
      list.append(node('p', 'music-drive-empty', !loaded ? 'Nog geen gegevens geladen.' : query ? 'Geen onderdelen gevonden.' : 'Deze map is leeg. Voeg een map of muziekkaart toe.'));
      return;
    }
    for (const row of matching) {
      const item = node('article', 'music-drive-item');
      const info = node('div', 'music-drive-item-label');
      if (row.type === 'folder') {
        info.append(node('span', 'music-drive-kind', 'MAP'), button(row.name, () => navigate(row.id), 'music-drive-name'));
      } else {
        const meta = [row.artist, row.bpm !== null ? row.bpm + ' BPM' : '', row.key, row.genre, stageLabels[row.status]].filter(Boolean).join(' · ');
        info.append(node('span', 'music-drive-kind', 'MUZIEKREFERENTIE · METADATA'), node('h3', '', row.name), node('p', '', meta));
        const notes = node('details', 'music-drive-notes');
        notes.append(node('summary', '', 'Muziekinformatie'));
        if (row.notes) notes.append(node('p', '', row.notes));
        if (row.isrc) notes.append(node('p', '', 'ISRC: ' + row.isrc));
        if (row.releaseDate) notes.append(node('p', '', 'Release: ' + row.releaseDate));
        if (row.link) {
          const link = node('a', '', 'Open externe privélink');
          link.href = row.link;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          notes.append(link);
        }
        info.append(notes);
      }
      if (query && row.parent) info.append(node('p', '', musicTrail(current.items, row.parent).map(part => part.name).join(' / ')));
      const actions = node('div', 'music-drive-actions');
      const changeBtn = button('Bewerken / verplaatsen', () => edit(row.type, row));
      const remove = button('Verwijderen', () => {
        if (window.confirm('Weet je zeker dat je "' + row.name + '" permanent uit je privé Music Drive wilt verwijderen?')) {
          void change({ kind: 'delete', id: row.id, expectedRevision: current.revision });
        }
      });
      changeBtn.disabled = !writableNow || pending;
      const nonEmpty = row.type === 'folder' && current.items.some(item => item.parent === row.id);
      remove.disabled = !writableNow || pending || nonEmpty;
      if (nonEmpty) {
        remove.title = 'Verplaats eerst de inhoud van deze map voordat je de map verwijdert.';
        info.append(node('small', 'music-drive-hint', 'Bevat nog onderdelen · verplaats eerst de inhoud om deze map te verwijderen.'));
      }
      actions.append(changeBtn, remove);
      item.append(info, actions);
      list.append(item);
    }
  }

  render();
  const unsubscribe = fb.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
    if (!alive) return;
    try {
      current = readMusicDrive(snap.exists() ? snap.data() : null);
      loaded = true;
      online = !snap.metadata.fromCache;
      syncStatusText();
      render();
      onChange({
        folders: current.items.filter(item => item.type === 'folder').length,
        tracks: current.items.filter(item => item.type === 'track').length,
        online: isWritable(),
      });
    } catch (error) {
      online = false;
      mutationError(error);
      render();
    }
  }, error => {
    if (!alive) return;
    online = false;
    mutationError(error);
    render();
  });
  return {
    dispose: () => { alive = false; unsubscribe(); root.replaceChildren(); },
    setCanWrite: next => {
      allowedWrite = Boolean(next);
      if (alive) { syncStatusText(); render(); }
    },
  };
}
