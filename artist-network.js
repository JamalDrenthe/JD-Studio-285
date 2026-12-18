/** Member-only, opt-in artist feed. Uses Studio 285's existing Firebase identity. */
const POSTS = 'artistNetworkPosts';
const ARTISTS = 'artistNetworkArtists';
const OWNERS = 'artistNetworkOwners';
const POST_LIMIT = 25;
const COMMENT_LIMIT = 20;

export function networkText(raw, { max, label }) {
  const clean = String(raw ?? '').trim();
  if (!clean || Array.from(clean).length > max) throw new Error(label + ': maximaal ' + max + ' tekens.');
  return clean;
}

export function mountArtistNetwork(root, { db, uid, firestore: f, approved = false }) {
  if (!root || !f || !db) throw new TypeError('Studio account context ontbreekt.');
  let closed = false, profile = null, stopFeed = () => {}, stopProfile = () => {}, stopArtist = () => {};
  let allowed = false, profileEpoch = 0, subscribedAlias = null;
  const feedCards = new Map();
  let posts = [];
  let activeThread = null;
  const document = root.ownerDocument;
  const node = (tag, cls, content) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (content !== undefined) element.textContent = content;
    return element;
  };
  const button = (label, work) => {
    const el = node('button', 'an-button', label);
    el.type = 'button';
    if (work) el.addEventListener('click', () => void run(el, work));
    return el;
  };
  const status = node('p', 'an-status');
  status.setAttribute('role', 'status');
  const inform = (message) => { if (!closed) status.textContent = message; };
  const formatError = (err) => {
    if (err?.code === 'permission-denied') return 'Geen toegang tot deze actie of bericht.';
    if (err?.code === 'unavailable') return 'De netwerkverbinding is niet beschikbaar.';
    if (!err?.code && err instanceof Error) return err.message;
    return 'Deze actie kon niet worden afgerond. Probeer het opnieuw.';
  };
  async function run(control, work) {
    if (closed || !allowed || control.disabled) return;
    control.disabled = true;
    inform('');
    try { await work(); } catch (error) { inform(formatError(error)); }
    finally { control.disabled = false; }
  }
  function field(type, labelText, max) {
    const label = node('label', 'an-field', labelText);
    const input = node(type);
    if (type === 'input') input.type = 'text';
    input.maxLength = max;
    input.required = true;
    label.append(input);
    return { label, input };
  }
  function formSubmit(form, label, work) {
    const submit = button(label);
    submit.type = 'submit';
    form.append(submit);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void run(submit, work);
    });
  }
  function formatDate(ts) {
    const date = ts?.toDate?.();
    return date instanceof Date && !Number.isNaN(date.valueOf())
      ? new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
      : 'Wordt geplaatst';
  }
  const section = node('section', 'an-network');
  section.setAttribute('aria-label', 'Artiestennetwerk');
  const hero = node('header', 'an-hero');
  hero.append(node('p', 'an-kicker', 'Studio 285 · Community'), node('h2', '', 'Artiestennetwerk'),
    node('p', '', 'Deel waar je aan werkt, zoek samenwerking en reageer op andere artiesten.'));
  section.append(hero, status);
  root.replaceChildren(section);
  const content = node('div', 'an-content');
  section.append(content);

  function stopThread() {
    activeThread?.unsubscribe();
    activeThread = null;
  }
  function reset() {
    ++profileEpoch;
    stopFeed(); stopProfile(); stopArtist(); stopThread();
    stopFeed = stopProfile = stopArtist = () => {};
    profile = null; subscribedAlias = null; feedCards.clear(); posts = [];
    content.replaceChildren();
  }
  if (!uid) {
    content.append(node('p', 'an-card', 'Log in om het artiestennetwerk te openen.'));
    return { setApproved: () => {}, dispose: () => { closed = true; root.replaceChildren(); } };
  }
  const anonProfile = f.doc(db, 'studioUsers', uid, 'artistNetwork', 'profile');
  const refs = {
    person: (alias) => f.doc(db, ARTISTS, alias),
    owner: (alias) => f.doc(db, OWNERS, alias),
    post: (id) => f.doc(db, POSTS, id),
  };
  const profileHost = node('div', 'an-compose-host');
  const feed = node('div', 'an-feed');
  feed.setAttribute('aria-label', 'Recente updates van artiesten');

  function renderComposer() {
    profileHost.replaceChildren();
    const panel = node('div', 'an-card');
    profileHost.append(panel);
    if (!profile) {
      panel.append(node('h3', '', 'Kies je artiestennaam'),
        node('p', '', 'Deze naam zien andere actieve Studio 285 leden zodra je deelneemt. Je accountgegevens, projecten en muziekmappen blijven privé.'));
      const form = node('form', 'an-form');
      const name = field('input', 'Naam in het netwerk', 60);
      form.append(name.label);
      formSubmit(form, 'Profiel zichtbaar maken', async () => {
        const displayName = networkText(name.input.value, { max: 60, label: 'Naam' });
        await f.runTransaction(db, async tx => {
          const existing = await tx.get(anonProfile);
          if (existing.exists()) return;
          const artist = f.doc(f.collection(db, ARTISTS));
          tx.set(refs.owner(artist.id), { uid });
          tx.set(artist, { displayName, createdAt: f.serverTimestamp(), updatedAt: f.serverTimestamp() });
          tx.set(anonProfile, { alias: artist.id });
        });
        inform('Je artiestenprofiel is zichtbaar.');
      });
      panel.append(form);
      return;
    }
    const header = node('div', 'an-card-header');
    header.append(node('h3', '', 'Plaats een update'), node('span', 'an-pill', profile.displayName));
    panel.append(header, node('p', 'an-muted', 'Zichtbaar voor actieve leden. Deel alleen wat je aan het netwerk wilt laten zien.'));
    const form = node('form', 'an-form');
    const text = field('textarea', 'Wat maak je op dit moment?', 1600);
    text.input.rows = 3;
    form.append(text.label);
    formSubmit(form, 'Delen met leden', async () => {
      const current = profile;
      if (!current) return;
      const body = networkText(text.input.value, { max: 1600, label: 'Update' });
      await f.addDoc(f.collection(db, POSTS), { alias: current.alias, displayName: current.displayName, body, createdAt: f.serverTimestamp() });
      text.input.value = '';
      inform('Update geplaatst.');
    });
    panel.append(form);
    const details = node('details', 'an-name-edit');
    details.append(node('summary', '', 'Artiestennaam wijzigen'));
    const rename = node('form', 'an-form');
    const name = field('input', 'Nieuwe artiestennaam', 60);
    name.input.value = profile.displayName;
    rename.append(name.label);
    formSubmit(rename, 'Nieuwe naam opslaan', async () => {
      if (!profile) return;
      const displayName = networkText(name.input.value, { max: 60, label: 'Naam' });
      await f.updateDoc(refs.person(profile.alias), { displayName, updatedAt: f.serverTimestamp() });
      inform('Naam bijgewerkt voor nieuwe updates en reacties. Bij bestaande berichten blijft de oorspronkelijke naam staan.');
    });
    details.append(rename);
    panel.append(details);
  }

  function deleteAction(label, action, confirm = true) {
    const box = node('div', 'an-actions');
    const ask = button(label);
    ask.addEventListener('click', () => {
      if (!confirm) return;
      const cancel = button('Annuleren');
      const apply = button('Definitief verwijderen', action);
      cancel.addEventListener('click', () => { box.replaceChildren(ask); ask.focus(); });
      box.replaceChildren(node('span', 'an-muted', 'Zeker weten?'), apply, cancel);
      cancel.focus();
    });
    box.append(ask);
    return box;
  }
  function refreshLikes(el, postId) {
    const alias = profile?.alias;
    if (!alias) return;
    return f.getDoc(f.doc(db, POSTS, postId, 'likes', alias)).then(doc => {
      if (!closed && el.isConnected) el.setAttribute('aria-pressed', String(doc.exists()));
    }).catch(() => {});
  }
  function openThread(post, article, opener) {
    if (activeThread?.id === post.id) {
      stopThread();
      article.querySelector('.an-thread')?.remove();
      opener.setAttribute('aria-expanded', 'false');
      return;
    }
    if (activeThread) {
      feedCards.get(activeThread.id)?.querySelector('.an-thread')?.remove();
      feedCards.get(activeThread.id)?.querySelector('.an-thread-button')?.setAttribute('aria-expanded', 'false');
      stopThread();
    }
    opener.setAttribute('aria-expanded', 'true');
    const thread = node('div', 'an-thread');
    thread.append(node('h4', '', 'Reacties'));
    const list = node('div', 'an-comment-list');
    const likes = node('p', 'an-muted', 'Waarderingen ophalen…');
    thread.append(likes, list);
    article.append(thread);
    const alias = profile?.alias;
    if (alias) {
      const form = node('form', 'an-form');
      const reply = field('textarea', 'Schrijf een reactie', 700);
      reply.input.rows = 2;
      form.append(reply.label);
      formSubmit(form, 'Reageren', async () => {
        if (!profile) return;
        const body = networkText(reply.input.value, { max: 700, label: 'Reactie' });
        await f.addDoc(f.collection(db, POSTS, post.id, 'comments'),
          { alias: profile.alias, displayName: profile.displayName, body, createdAt: f.serverTimestamp() });
        reply.input.value = '';
        inform('Reactie geplaatst.');
      });
      thread.append(form);
    }
    const replies = f.query(f.collection(db, POSTS, post.id, 'comments'), f.orderBy('createdAt', 'desc'), f.limit(COMMENT_LIMIT));
    const likesQuery = f.query(f.collection(db, POSTS, post.id, 'likes'), f.limit(26));
    const dropReplies = f.onSnapshot(replies, snap => {
      if (closed) return;
      list.replaceChildren();
      if (snap.empty) list.append(node('p', 'an-muted', 'Nog geen reacties.'));
      for (const comment of snap.docs) {
        const data = comment.data();
        const item = node('div', 'an-comment');
        item.append(node('strong', '', data.displayName), node('small', 'an-muted', formatDate(data.createdAt)),
          node('p', 'an-body', data.body));
        if (alias && alias === data.alias) item.append(deleteAction('Eigen reactie verwijderen', async () => {
          await f.deleteDoc(comment.ref); inform('Reactie verwijderd.');
        }));
        list.append(item);
      }
    }, () => { list.replaceChildren(node('p', 'an-muted', 'Reacties niet beschikbaar.')); });
    const dropLikes = f.onSnapshot(likesQuery, snap => {
      if (closed) return;
      likes.textContent = snap.size > 25 ? 'Meer dan 25 waarderingen' : snap.size + ' waardering(en)';
    }, () => { likes.textContent = 'Waarderingen niet beschikbaar.'; });
    activeThread = { id: post.id, unsubscribe: () => { dropReplies(); dropLikes(); } };
  }
  function populateFeed() {
    if (closed) return;
    const ids = new Set(posts.map(post => post.id));
    if (activeThread && !ids.has(activeThread.id)) stopThread();
    for (const [id,card] of feedCards) if (!ids.has(id)) { card.remove(); feedCards.delete(id); }
    feed.querySelector('.an-feed-empty')?.remove();
    if (!posts.length) {
      feed.append(node('p', 'an-card an-feed-empty', 'Er zijn nog geen updates van leden.'));
      return;
    }
    for (const [index, post] of posts.entries()) {
      let article = feedCards.get(post.id);
      if (!article) {
        article = node('article', 'an-card an-post');
        const head = node('div', 'an-card-header');
        head.append(node('h3', '', post.displayName), node('small', 'an-muted', formatDate(post.createdAt)));
        article.append(head, node('p', 'an-body', post.body));
        const actions = node('div', 'an-actions');
        const reply = button('Reacties bekijken');
        reply.classList.add('an-thread-button');
        reply.setAttribute('aria-expanded', 'false');
        reply.addEventListener('click', () => openThread(post, article, reply));
        if (profile) {
          const like = button('Vind ik leuk', async () => {
            const alias = profile?.alias;
            if (!alias) return;
            const ref = f.doc(db, POSTS, post.id, 'likes', alias);
            const next = await f.runTransaction(db, async tx => {
              const before = await tx.get(ref);
              if (before.exists()) { tx.delete(ref); return false; }
              tx.set(ref, { createdAt: f.serverTimestamp() });
              return true;
            });
            if (like.isConnected) like.setAttribute('aria-pressed', String(next));
          });
          like.setAttribute('aria-pressed', 'false');
          actions.append(like);
          // Initially hydrate only the newest six to bound feed-read amplification.
          if (index < 6) void refreshLikes(like, post.id);
          if (post.alias === profile.alias) actions.append(deleteAction('Eigen bericht verwijderen', async () => {
            await f.deleteDoc(refs.post(post.id)); inform('Bericht verwijderd.');
          }));
        }
        actions.append(reply);
        article.append(actions);
        feedCards.set(post.id, article);
      }
      if (feed.children[index] !== article) feed.insertBefore(article, feed.children[index] ?? null);
    }
  }
  function startNetwork() {
    content.append(profileHost, feed);
    renderComposer();
    const updateFeed = f.query(f.collection(db, POSTS), f.orderBy('createdAt','desc'), f.limit(POST_LIMIT));
    stopFeed = f.onSnapshot(updateFeed, snap => {
      if (closed || !allowed) return;
      posts = snap.docs.map(x => ({ id: x.id, ...x.data() }));
      populateFeed();
    }, () => {
      stopThread();posts = [];feedCards.clear();
      feed.replaceChildren(node('p','an-card','De feed is niet beschikbaar.'));
    });
    stopProfile = f.onSnapshot(anonProfile, snap => {
      const alias = snap.data()?.alias;
      if (!alias || subscribedAlias === alias) return;
      subscribedAlias = alias;
      const point = ++profileEpoch;
      stopArtist();
      stopArtist = f.onSnapshot(refs.person(alias), record => {
        if (closed || !allowed || point !== profileEpoch || !record.exists()) return;
        const next = record.data();
        if (profile?.alias === alias && profile?.displayName === next.displayName) return;
        profile = { alias, displayName: next.displayName };
        stopThread(); feedCards.clear(); feed.replaceChildren();
        renderComposer(); populateFeed();
      }, () => inform('Het artiestenprofiel kon niet worden opgehaald.'));
    }, () => inform('Het artiestenprofiel kon niet worden opgehaald.'));
  }

  function setAllowed(next) {
    if (closed || next === allowed) return;
    allowed = next;
    reset();
    if (next) startNetwork();
    else content.append(node('p','an-card','Het artiestennetwerk is beschikbaar voor goedgekeurde leden met een actief abonnement.'));
  }
  if (approved) setAllowed(true);
  else content.append(node('p','an-card','Het artiestennetwerk is beschikbaar voor goedgekeurde leden met een actief abonnement.'));
  return {
    setApproved: (next) => setAllowed(next === true),
    dispose: () => { closed = true; reset(); root.replaceChildren(); },
  };
}
