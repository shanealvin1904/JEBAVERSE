/* A shared editorial grid, a private saved-review shelf, and quiet reading controls. */
function updateSavedReviewCount(value) {
  if (!Number.isInteger(Number(value)) || Number(value) < 0) return;
  savedReviewCount = Number(value);
  document
    .querySelectorAll('[data-saved-count]')
    .forEach((el) => (el.textContent = String(savedReviewCount)));
}
function updateReviewScopeHeading() {
  const heading = document.querySelector('.social-home .social-feed-heading h2');
  if (heading)
    heading.innerHTML =
      {
        all: 'The <em>conversation.</em>',
        following: 'People you <em>follow.</em>',
        mine: 'Your <em>reviews.</em>',
        saved: 'Saved for <em>later.</em>',
      }[socialScope] || 'Latest <em>reviews.</em>';
}
function openSavedReviews() {
  reviewRequest++;
  socialScope = 'saved';
  if (page() === 'community') renderCommunity();
  else location.hash = 'community';
}
async function saveReviewForLater(id, saved, button) {
  if (!account) return signIn();
  const owner = account.id;
  button.disabled = true;
  window.JebaInteractions?.pending(button, true);
  try {
    const d = await api('review-save', { id, saved }, owner);
    if (account?.id !== owner) return;
    const review = reviewStore.get(id);
    if (review) review.saved = d.saved;
    updateSavedReviewCount(d.count);
    document.querySelectorAll('[data-review-save]').forEach((el) => {
      if (el.dataset.reviewSave !== id) return;
      el.setAttribute('aria-pressed', String(d.saved));
      el.setAttribute(
        'aria-label',
        (d.saved ? 'Unsave' : 'Save') + ' review' + (review?.name ? ' by ' + review.name : ''),
      );
      el.textContent = d.saved ? '▰ Saved' : '▱ Save';
      el.onclick = () => saveReviewForLater(id, !d.saved, el);
    });
    if (socialScope === 'saved' && document.querySelector('#socialFeed')) loadSocialFeed();
    window.JebaInteractions?.complete(button);
    toast(d.saved ? 'Saved to your reading shelf' : 'Removed from saved reviews');
  } catch (error) {
    report(error);
  } finally {
    window.JebaInteractions?.pending(button, false);
    if (button.isConnected) button.disabled = false;
  }
}
function focusMovieSearch() {
  const search = document.querySelector('#search');
  search.focus();
  search.select();
}
const editorialHomeSocial = homeSocial;
homeSocial = function () {
  if (document.body.classList.contains('reference-edition')) return;
  editorialHomeSocial();
  const intro = main.querySelector('.editorial-intro');
  if (!intro) return;
  intro.classList.add('editorial-hero');
  const grid = document.createElement('div');
  grid.className = 'editorial-hero-grid';
  const copy = document.createElement('div');
  copy.className = 'editorial-hero-copy';
  for (const selector of ['.kinetic-title', '.kinetic-interaction-line', '.intro-bottomline']) {
    const element = intro.querySelector(selector);
    if (element) copy.append(element);
  }
  const notebook = document.createElement('aside');
  notebook.className = 'home-notebook';
  notebook.setAttribute('aria-labelledby', 'notebookTitle');
  notebook.innerHTML = `<span class="eyebrow">YOUR PERSONAL INDEX</span><h2 id="notebookTitle">Your<br><em>notebook.</em></h2><div class="notebook-links"><a href="#watchlist"><span><small>01</small> Watchlist</span><b>${accountReady ? state.watch?.length || 0 : '—'}</b></a><a href="#diary"><span><small>02</small> Film diary</span><b>${accountReady ? state.diary?.length || 0 : '—'}</b></a><button type="button" onclick="openSavedReviews()"><span><small>03</small> Saved reviews</span><b data-saved-count>${savedReviewCount === null ? '—' : savedReviewCount}</b></button></div><button type="button" class="notebook-search" onclick="focusMovieSearch()">Find a film <kbd>/</kbd></button>`;
  grid.append(copy, notebook);
  intro.insertBefore(grid, intro.querySelector('.type-ribbon'));
  updateReviewScopeHeading();
  homeTypeMotion?.measure();
  homeTypeMotion?.scroll();
  if (document.fonts?.ready)
    document.fonts.ready.then(() => {
      if (intro.isConnected) homeTypeMotion?.measure();
    });
};
const editorialAccount = renderAccount;
renderAccount = function () {
  editorialAccount();
  const cards = [...main.querySelectorAll('.account-login-card')];
  if (cards.length) {
    const grid = document.createElement('div');
    grid.className = 'account-settings-grid';
    cards[0].before(grid);
    cards.forEach((card) => grid.append(card));
  }
};
function readReviewReaderPreference() {
  const fallback = { focus: false, size: 20 };
  try {
    const value = JSON.parse(localStorage.getItem('jeba-reader:' + account.id));
    if (
      value &&
      typeof value.focus === 'boolean' &&
      [16, 18, 20, 22, 24, 26, 28].includes(value.size)
    )
      return value;
  } catch {}
  return fallback;
}
function applyReviewReaderPreference(root, prefs, save = false) {
  root.classList.toggle('focus-reading', prefs.focus);
  root.style.setProperty('--reader-size', prefs.size + 'px');
  const focus = root.querySelector('[data-reader-focus]');
  focus.setAttribute('aria-pressed', String(prefs.focus));
  focus.textContent = prefs.focus ? 'Exit focus ↗' : 'Focus reading ↗';
  root.querySelector('[data-reader-smaller]').disabled = prefs.size <= 16;
  root.querySelector('[data-reader-larger]').disabled = prefs.size >= 28;
  root.querySelector('[data-reader-size]').textContent = String(prefs.size);
  if (reviewPageScene) reviewPageScene.setMotion(!prefs.focus && sceneMotionEnabled());
  if (save)
    try {
      localStorage.setItem('jeba-reader:' + account.id, JSON.stringify(prefs));
    } catch {}
}
const editorialReview = renderUserReview;
renderUserReview = async function (id) {
  const pending = editorialReview(id),
    version = reviewPageVersion;
  await pending;
  if (version !== reviewPageVersion || page() !== 'review/' + id || currentReviewId !== id) return;
  const root = main.querySelector('.user-review-page'),
    reading = root?.querySelector('.review-edition-reading');
  if (!reading || reading.querySelector('.reading-toolbar')) return;
  const owner = account?.id,
    prefs = readReviewReaderPreference(),
    toolbar = document.createElement('div');
  toolbar.className = 'reading-toolbar';
  toolbar.innerHTML =
    '<button type="button" data-reader-focus aria-pressed="false">Focus reading ↗</button><div role="group" aria-label="Review text size"><button type="button" data-reader-smaller aria-label="Decrease review text size">A−</button><span data-reader-size aria-live="polite">20</span><button type="button" data-reader-larger aria-label="Increase review text size">A＋</button></div>';
  reading.prepend(toolbar);
  const current = () => root.isConnected && account?.id === owner && currentReviewId === id;
  toolbar.querySelector('[data-reader-focus]').onclick = () => {
    if (!current()) return;
    prefs.focus = !prefs.focus;
    applyReviewReaderPreference(root, prefs, true);
  };
  toolbar.querySelector('[data-reader-smaller]').onclick = () => {
    if (!current()) return;
    prefs.size = Math.max(16, prefs.size - 2);
    applyReviewReaderPreference(root, prefs, true);
  };
  toolbar.querySelector('[data-reader-larger]').onclick = () => {
    if (!current()) return;
    prefs.size = Math.min(28, prefs.size + 2);
    applyReviewReaderPreference(root, prefs, true);
  };
  applyReviewReaderPreference(root, prefs);
};
const editorialRender = render;
render = function () {
  document.body.dataset.view = page().split('/')[0];
  editorialRender();
};
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || dialog.open) return;
  const editable = event.target.closest?.('input,textarea,select,[contenteditable=true]');
  if (event.key === '/' && !editable) {
    event.preventDefault();
    focusMovieSearch();
  }
  if (event.key === 'Escape' && document.activeElement === document.querySelector('#search')) {
    event.preventDefault();
    document.querySelector('#search').value = '';
    searchVersion++;
    searchAbort?.abort();
    clearTimeout(searchTimer);
    render();
  }
});
render();
