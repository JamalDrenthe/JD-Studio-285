// Progressive enhancement: static catalog remains accessible without JS.
(() => {
  const toolbar = document.querySelector('.fx-toolbar');
  const search = document.querySelector('#fx-search');
  const cards = [...document.querySelectorAll('.fx-card')];
  const groups = [...document.querySelectorAll('[data-fx-group]')];
  if (!toolbar || !search || !cards.length) return;
  const filters = [...document.querySelectorAll('[data-filter]')];
  let category = 'all';
  const refresh = () => {
    const term = search.value.trim().toLocaleLowerCase('nl');
    let shown = 0;
    for (const card of cards) {
      const match = (category === 'all' || card.dataset.group === category)
        && (!term || card.textContent.toLocaleLowerCase('nl').includes(term));
      card.hidden = !match;
      if (match) shown += 1;
    }
    for (const group of groups) group.hidden = !group.querySelector('.fx-card:not([hidden])');
    document.querySelector('#fx-count').textContent = shown === 1 ? '1 scène' : shown + ' scènes';
    document.querySelector('#fx-empty').hidden = shown !== 0;
  };
  filters.forEach(btn => btn.addEventListener('click', () => {
    category = btn.dataset.filter;
    filters.forEach(item => item.setAttribute('aria-pressed', String(item === btn)));
    refresh();
  }));
  search.addEventListener('input', refresh);
  toolbar.hidden = false;
  const dialog = document.querySelector('#fx-lightbox');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const image = document.querySelector('#fx-lightbox-img');
  const caption = document.querySelector('#fx-lightbox-title');
  const original = document.querySelector('#fx-original');
  const close = document.querySelector('#fx-lightbox-close');
  let previousFocus = null;
  document.querySelectorAll('[data-fx-image]').forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    previousFocus = link;
    const label = link.querySelector('img')?.alt || link.closest('.fx-card')?.querySelector('h3')?.textContent || link.getAttribute('aria-label') || 'Studio 285 screenshot';
    image.src = link.href;
    image.alt = label;
    caption.textContent = label;
    original.href = link.href;
    dialog.showModal();
    close.focus();
  }));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { image.removeAttribute('src'); previousFocus?.focus(); });
})();
