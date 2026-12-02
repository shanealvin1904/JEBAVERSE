/* A single menu keeps the opening composition quiet. Existing search and log controls retain their handlers. */
(() => {
  const header = document.querySelector('.app-header');
  if (!header) return;
  const field = document.querySelector('#search'),
    search = field.closest('.search'),
    log = document.querySelector('#log'),
    brand = header.querySelector('.brand');
  brand.dataset.appNav = '';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'ref-menu-toggle';
  toggle.textContent = 'Menu';
  toggle.setAttribute('aria-haspopup', 'dialog');
  toggle.setAttribute('aria-controls', 'referenceNavigation');
  toggle.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('dialog');
  menu.id = 'referenceNavigation';
  menu.setAttribute('aria-labelledby', 'referenceMenuTitle');
  menu.innerHTML =
    '<header><h2 id="referenceMenuTitle" class="sr-only">Explore JEBAVERSE</h2><button type="button" class="ref-menu-close" aria-label="Close menu">Close</button></header><nav id="primaryNavigation" aria-label="Primary navigation">' +
    [
      ['discover', 'Home'],
      ['films', 'Films'],
      ['community', 'Reviews'],
      ['journey', 'Your story'],
      ['account', 'Account'],
    ]
      .map(([route, label]) => `<a href="#${route}" data-app-nav>${label}</a>`)
      .join('') +
    '</nav><nav class="ref-menu-secondary" aria-label="Your collection"><a href="#watchlist" data-app-nav>Watchlist</a><a href="#diary" data-app-nav>Film diary</a><a href="#lists" data-app-nav>Collections</a><a href="#stats" data-app-nav>Viewing stats</a></nav><div class="ref-menu-utility"><button type="button" data-menu-search>Search films</button></div>';
  const dock = document.createElement('section');
  dock.id = 'filmSearchDock';
  dock.setAttribute('aria-label', 'Find a film');
  dock.hidden = true;
  search.id = 'headerFilmSearch';
  field.placeholder = 'Search a film…';
  dock.append(search);
  main.before(dock);
  header.append(toggle);
  document.body.append(menu);
  menu.querySelector('.ref-menu-utility').append(log);
  const motion = document.querySelector('.site-motion-control');
  if (motion) menu.querySelector('.ref-menu-utility').append(motion);
  function close() {
    if (menu.open) menu.close();
  }
  log.addEventListener('click', close, { capture: true });
  function clearSearch() {
    field.value = '';
    searchVersion++;
    searchAbort?.abort();
    clearTimeout(searchTimer);
  }
  function sync() {
    const route = (location.hash.slice(1) || 'discover').split('/')[0],
      query = !!field.value.trim(),
      active = query
        ? 'films'
        : { film: 'films', review: 'community', member: 'community' }[route] || route;
    dock.hidden = !query && route !== 'films';
    for (const link of menu.querySelectorAll('#primaryNavigation a')) {
      if (link.getAttribute('href') === '#' + active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  toggle.onclick = () => {
    menu.showModal();
    toggle.setAttribute('aria-expanded', 'true');
  };
  menu.querySelector('.ref-menu-close').onclick = close;
  menu.addEventListener('close', () => toggle.setAttribute('aria-expanded', 'false'));
  focusMovieSearch = () => {
    close();
    if (location.hash !== '#films') {
      clearSearch();
      location.hash = 'films';
    }
    sync();
    field.focus();
    field.select();
  };
  menu.querySelector('[data-menu-search]').onclick = focusMovieSearch;
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[data-app-nav]');
    if (
      !link ||
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    const href = link.getAttribute('href');
    if (!href?.startsWith('#')) return;
    clearSearch();
    close();
    if (href === (location.hash || '#discover')) {
      event.preventDefault();
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    sync();
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (
        event.key === '/' &&
        !event.target.closest?.('input,textarea,select,[contenteditable=true]') &&
        !dialog.open &&
        !menu.open
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        focusMovieSearch();
      } else if (event.key === 'Escape' && event.target === field) {
        event.preventDefault();
        event.stopImmediatePropagation();
        clearSearch();
        render();
        sync();
        toggle.focus();
      }
    },
    true,
  );
  field.addEventListener('input', sync);
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      field.blur();
    }
  });
  addEventListener('hashchange', () => {
    close();
    if ((location.hash.slice(1) || 'discover').split('/')[0] !== 'films' && field.value.trim())
      clearSearch();
    sync();
  });
  addEventListener('pagehide', close);
  addEventListener('pageshow', sync);
  sync();
  const footer = document.querySelector('.shell>footer'),
    exportButton = document.querySelector('#export');
  if (footer) {
    footer.className = 'ref-footer';
    footer.innerHTML =
      '<div class="ref-footer-inner"><a href="#discover" class="ref-footer-word" data-app-nav>JEBAVERSE</a><nav class="ref-footer-links" aria-label="Footer navigation"><a href="#films" data-app-nav>Films</a><a href="#community" data-app-nav>Reviews</a><a href="#account" data-app-nav>Account</a></nav><div class="ref-footer-meta"><small>This product uses the TMDB API but is not endorsed or certified by TMDB. Images © their respective rights holders.</small></div></div>';
    footer.querySelector('.ref-footer-meta').append(exportButton);
  }
})();
