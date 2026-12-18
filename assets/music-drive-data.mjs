const ID = /^[a-f0-9]{32}$/;
const statusSet = new Set(['idee', 'opname', 'mix', 'master', 'uitgebracht']);
const MAX_ITEMS = 160;
const MAX_PAYLOAD_BYTES = 170000;

export function safeMusicLink(value) {
  const clean = String(value ?? '').trim();
  if (!clean || clean.length > 700) return '';
  try {
    const url = new URL(clean);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password && url.href.length <= 700 ? url.href : '';
  } catch { return ''; }
}

function bound(value, max) { return String(value ?? '').trim().slice(0, max); }
export function normalizeMusicTrack(input = {}) {
  const bpm = input.bpm === '' || input.bpm == null ? null : Number(input.bpm);
  if (bpm !== null && (!Number.isFinite(bpm) || bpm < 10 || bpm > 522)) {
    throw new Error('Gebruik een tempo tussen 10 en 522 BPM.');
  }
  const link = safeMusicLink(input.link);
  if (String(input.link ?? '').trim() && !link) throw new Error('Gebruik een geldige HTTPS-link.');
  const rawDate = bound(input.releaseDate, 10);
  const date = rawDate ? new Date(rawDate + 'T00:00:00Z') : null;
  if (rawDate && (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || !date || Number.isNaN(+date)
      || date.toISOString().slice(0, 10) !== rawDate)) throw new Error('Kies een geldige releasedatum.');
  return {
    artist: bound(input.artist, 100),
    bpm: bpm === null ? null : Math.round(bpm * 100) / 100,
    key: bound(input.key, 24),
    genre: bound(input.genre, 60),
    isrc: bound(input.isrc, 16).toUpperCase(),
    status: statusSet.has(input.status) ? input.status : 'idee',
    releaseDate: rawDate,
    notes: bound(input.notes, 900),
    link,
  };
}

function asItem(record) {
  if (!record || typeof record !== 'object' || !ID.test(record.id) ||
      !['folder', 'track'].includes(record.type) || !(record.parent === null || ID.test(record.parent))) {
    throw new Error('De muziekbibliotheek heeft een onbekende indeling.');
  }
  if (typeof record.name !== 'string' || !record.name.trim() || record.name.length > 100) {
    throw new Error('Gebruik een naam van 1 tot 100 tekens.');
  }
  return {
    id: record.id,
    type: record.type,
    parent: record.parent,
    name: record.name.trim(),
    ...(record.type === 'track' ? normalizeMusicTrack(record) : {}),
  };
}

// A corrupt saved library is never silently overwritten or interpreted as empty.
export function readMusicDrive(data) {
  if (data == null) return { revision: 0, items: [] };
  if (data.schema !== 1 || !Number.isSafeInteger(data.revision) || data.revision < 1 ||
      typeof data.payload !== 'string' || new TextEncoder().encode(data.payload).length > MAX_PAYLOAD_BYTES) {
    throw new Error('De muziekbibliotheek heeft een onbekende indeling.');
  }
  const decoded = JSON.parse(data.payload);
  if (!Array.isArray(decoded) || decoded.length > MAX_ITEMS) throw new Error('Ongeldige muziekbibliotheek.');
  const items = decoded.map(asItem);
  const byId = new Map(items.map(item => [item.id, item]));
  if (byId.size !== items.length) throw new Error('Dubbele nummers of mappen in de muziekbibliotheek.');
  for (const item of items) {
    let parent = item.parent;
    const visited = new Set([item.id]);
    while (parent !== null) {
      const row = byId.get(parent);
      if (row?.type !== 'folder' || visited.has(parent)) throw new Error('De mapstructuur is ongeldig.');
      visited.add(parent);
      parent = row.parent;
    }
  }
  return { revision: data.revision, items };
}

export function changeMusicDrive(current, action) {
  if (typeof action?.expectedRevision === 'number' && action.expectedRevision !== current.revision) {
    throw new Error('Conflict: je muziekbibliotheek is intussen in een andere sessie gewijzigd. Bekijk de nieuwste versie en probeer opnieuw.');
  }
  let items = current.items.map(item => ({ ...item }));
  const existing = items.find(item => item.id === action.id);
  if (!ID.test(action.id)) throw new Error('Ongeldig bibliotheekonderdeel.');
  if (action.kind === 'delete') {
    if (!existing) throw new Error('Dit onderdeel bestaat niet meer.');
    if (items.some(item => item.parent === action.id)) throw new Error('Verplaats eerst de inhoud van deze map.');
    items = items.filter(item => item.id !== action.id);
  } else {
    if (!['create', 'edit'].includes(action.kind) || (action.kind === 'create' ? existing : !existing)) {
      throw new Error('Deze wijziging is niet meer beschikbaar. Open het onderdeel opnieuw.');
    }
    const parent = action.parent ?? null;
    if (parent !== null && !items.some(item => item.id === parent && item.type === 'folder')) {
      throw new Error('De doelmap bestaat niet meer.');
    }
    const item = asItem({ ...action.fields, id: action.id, parent, type: existing?.type ?? action.type });
    const collision = items.some(other => other.id !== item.id && other.parent === parent &&
      other.type === item.type && other.name.toLocaleLowerCase('nl') === item.name.toLocaleLowerCase('nl'));
    if (collision) throw new Error('In deze map bestaat al een onderdeel met die naam.');
    items = existing ? items.map(other => other.id === item.id ? item : other) : [...items, item];
  }
  if (items.length > MAX_ITEMS) throw new Error('Deze muziekbibliotheek ondersteunt maximaal 160 mappen en muziekkaarten samen.');
  const payload = JSON.stringify(items);
  if (new TextEncoder().encode(payload).length > MAX_PAYLOAD_BYTES) throw new Error('Je muziekbibliotheek is vol. Maak een kaart wat korter.');
  const next = { schema: 1, revision: current.revision + 1, payload };
  // Revalidates the whole parent graph; even stale concurrent edits cannot orphan or loop folders.
  return { ...next, items: readMusicDrive(next).items };
}

export function musicTrail(items, parent) {
  const byId = new Map(items.map(item => [item.id, item]));
  const trail = [];
  while (parent && byId.has(parent)) {
    const item = byId.get(parent);
    trail.unshift(item);
    parent = item.parent;
  }
  return trail;
}
