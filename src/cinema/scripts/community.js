/* Live discovery and account/community integration. */
let account = null,
  accountReady = false,
  searchTimer,
  searchAbort,
  searchVersion = 0,
  cloudQueue = Promise.resolve();
const baseRender = render,
  baseSave = save,
  baseDetail = detail,
  baseLog = openLog;
navs.splice(1, 0, ['community', '◉', 'Community']);
navs.push(['account', '◎', 'Your account']);
const localSnapshot = JSON.parse(JSON.stringify(state));
async function api(path, body, expectedOwner = account?.id) {
  const auth = path.startsWith('auth/');
  const accountBound = !auth || /^auth\/(link|change-password|pin-setup|logout-all)$/.test(path);
  if (accountBound && expectedOwner && account?.id !== expectedOwner)
    throw Error('Your account changed. Reload before saving.');
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 25000);
  try {
    const headers = {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(accountBound && expectedOwner ? { 'X-Jebaverse-Account': expectedOwner } : {}),
    };
    const r = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await r.json().catch(() => {
      throw Error('The service is temporarily unavailable. Please try again.');
    });
    if (accountBound && expectedOwner && account?.id !== expectedOwner)
      throw Error('Your account changed. Reload before saving.');
    if (!r.ok) {
      if (r.status === 401) {
        document.documentElement.style.visibility = 'hidden';
        location.replace(
          window.JebaReturn?.login('intent=login') || '/cinema/login.html?intent=login',
        );
      }
      if (data.needsCharacter) location.replace('/cinema/login.html?step=character');
      throw Error(data.error || 'Something went wrong');
    }
    if (
      [
        'auth/signup',
        'auth/login',
        'auth/pin-login',
        'auth/logout',
        'auth/lock',
        'auth/recover',
        'auth/change-password',
        'auth/logout-all',
      ].includes(path)
    )
      window.jebaSessionChanged?.();
    if (data.progress && window.updateJourneyProgress)
      window.updateJourneyProgress(data.progress, body !== undefined);
    return data;
  } catch (error) {
    if (error.name === 'AbortError')
      throw Error('The request took too long. Your changes are still here; please try again.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
function report(e) {
  toast(e.message || 'Please try again');
}
function signIn() {
  location.href = '/cinema/login.html?step=character';
}
function syncPayload() {
  return JebaCollection.normalizeCollection({ ...state, filmCache: films.slice(12) });
}
function installCache(cache) {
  const normalized = JebaCollection.normalizeCollection({
    watch: [],
    diary: [],
    lists: [],
    filmCache: cache,
  });
  for (const film of normalized.filmCache) films[film.id] = film;
}
async function bootAccount() {
  try {
    const data = await (window.jebaAccessReady || api('me'));
    if (!data) return;
    account = data.user;
    if (account) account.isOwner = !!data.isOwner;
    if (!account) {
      location.replace('/cinema/login.html');
      return;
    }
    if (!account.onboarded) {
      location.replace('/cinema/login.html?step=character');
      return;
    }
    films.length = 12;
    let s = {};
    try {
      s = JSON.parse(account.collection);
    } catch {}
    state = JebaCollection.normalizeCollection(s);
    installCache(state.filmCache);
    if (document.readyState === 'loading')
      await new Promise((resolve) =>
        document.addEventListener('DOMContentLoaded', resolve, { once: true }),
      );
    accountReady = true;
    window.renderCharacterBrand?.(account.character);
    document.querySelector('.account-link').textContent = account.name;
    document.querySelector('.local').textContent = '◉ CLOUD COLLECTION';
    render();
    document.documentElement.classList.remove('access-check');
    window.refreshJourney?.();
  } catch (e) {
    location.replace('/cinema/login.html?reason=unavailable');
  }
}

render = function () {
  baseRender();
  if (document.querySelector('#search').value.trim()) return;
  if (page() === 'community') renderCommunity();
  if (page() === 'account') renderAccount();
};
function renderAccount() {
  main.innerHTML =
    '<div class="eyebrow">YOUR IDENTITY / YOUR UNIVERSE</div>' +
    heading('Your account') +
    (account
      ? `<section class="feature"><div class="review-head"><div class="avatar">${esc(account.name.charAt(0))}</div><div><h3>${esc(account.name)}</h3><p class="profile-bio">${esc(account.bio || 'No bio yet.')}</p></div></div><div class="actions"><button onclick="editProfile()">Edit profile</button><button onclick="location.href='/cinema/login.html?step=character'">Change character</button><button onclick="importLocal()">Import this browser’s collection</button>${account.isOwner ? '<a class="account-link" href="owner.html">Member control room ↗</a>' : ''}<button onclick="signOutAccount()">Sign out ↗</button></div></section><div class="account-banner">Your watchlist, diary and collections belong to this account and are saved to the cloud.</div>`
      : '<section class="feature"><h3>Your cinema universe, everywhere.</h3><p>Keep your films across devices. Publish reviews under a screen name. Find your people.</p><button class="primary" onclick="signIn()">Sign in with ChatGPT ↗</button></section>');
}
function editProfile() {
  show(
    `<h2>Edit your profile</h2><form id="profileform"><label for="screenname">Screen name</label><input id="screenname" maxlength="40" required value="${esc(account.name)}"><label for="bio">Bio</label><textarea id="bio" maxlength="240">${esc(account.bio)}</textarea><button class="primary">Save profile</button></form>`,
  );
  document.querySelector('#profileform').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter;
    b.disabled = true;
    try {
      const name = document.querySelector('#screenname').value.trim(),
        bio = document.querySelector('#bio').value.trim();
      await api('profile', { name, bio });
      account.name = name;
      account.bio = bio;
      document.querySelector('.account-link').textContent = name;
      dialog.close();
      render();
      toast('Profile updated');
    } catch (e) {
      report(e);
    } finally {
      b.disabled = false;
    }
  };
}
async function importLocal() {
  if (!account) return signIn();
  show(
    '<h2>Import your local collection?</h2><p>This replaces the collection saved to your account with the collection from this browser. Export your account collection first if you want to keep both.</p><button class="primary" id="confirmImport">Replace with local collection</button>',
  );
  document.querySelector('#confirmImport').onclick = async () => {
    try {
      await api('collection', localSnapshot);
      state = JebaCollection.normalizeCollection(localSnapshot);
      installCache(state.filmCache);
      dialog.close();
      render();
      toast('Collection imported');
    } catch (e) {
      report(e);
    }
  };
}
let feed = [];
async function renderCommunity() {
  main.innerHTML = `<div class="eyebrow">GOOD FILMS. BETTER CONVERSATIONS.</div>${heading('The community frequency', 'REVIEWS FROM YOUR COMMUNITY')}<div class="community-layout"><div id="feed"><div class="loading">Tuning into the conversation…</div></div><aside class="community-aside" style="position:static;width:auto;display:block"><div class="eyebrow">PASS THE OBSESSION ON</div><h2>What stayed with you?</h2><p>A scene. A score. An ending you’re still thinking about. Share your take with the community.</p><button class="primary" onclick="compose()">＋ Write a review</button><p>Reviews are visible to people who can access this site. Your diary stays personal.</p><button onclick="renderCommunity()">↻ Refresh feed</button></aside></div>`;
  try {
    const d = await api('feed');
    if (page() !== 'community' || document.querySelector('#search').value) return;
    feed = d.posts;
    document.querySelector('#feed').innerHTML = feed.length
      ? feed.map(postCard).join('')
      : '<div class="empty">The opening credits are rolling.<br>Be the first to share a film worth talking about.<br><button onclick="compose()">Write the first review</button></div>';
  } catch (e) {
    const el = document.querySelector('#feed');
    if (el)
      el.innerHTML = `<div class="empty">${esc(e.message)}<br><button onclick="renderCommunity()">Try again</button></div>`;
  }
}
function postCard(p) {
  return `<article class="review"><div class="review-head"><div class="avatar">${esc(p.name.charAt(0))}</div><div><b>${esc(p.name)}</b><br><small>${new Date(p.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · <span style="color:var(--cyan)">${p.rating / 2} / 5 ★</span></small></div></div><h3>${esc(p.film)}</h3>${p.spoiler ? `<details><summary>Contains spoilers · reveal review</summary><p>${esc(p.body)}</p></details>` : `<p>${esc(p.body)}</p>`}<div class="actions"><button onclick="likePost('${p.id}',${!p.liked},this)">${p.liked ? '♥' : '♡'} ${p.likes}</button><button onclick="commentsFor('${p.id}')">◌ ${p.comments} comments</button>${account?.id === p.user_id ? `<button onclick="deletePost('${p.id}')">Delete</button>` : ''}</div></article>`;
}
async function likePost(id, liked, button) {
  if (!account) return signIn();
  button.disabled = true;
  try {
    await api('like', { id, liked });
    await renderCommunity();
  } catch (e) {
    report(e);
    button.disabled = false;
  }
}
function compose() {
  if (!account) return signIn();
  show(
    `<div class="eyebrow">BROADCAST YOUR TAKE</div><h2>Write a review</h2><form id="postform"><label for="postfilm">Film title</label><input id="postfilm" required maxlength="200" placeholder="What did you watch?" list="filmnames"><datalist id="filmnames">${films.map((f) => `<option value="${esc(f.title)}">`).join('')}</datalist><label for="postrating">Your rating</label><select id="postrating">${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}" ${i === 7 ? 'selected' : ''}>${(i + 1) / 2} / 5</option>`).join('')}</select><label for="postbody">Review</label><textarea id="postbody" maxlength="3000" required placeholder="Make someone fall in love with cinema."></textarea><label><input type="checkbox" id="postspoiler" style="width:auto"> Contains spoilers</label><p>Your screen name and review will appear in the community feed.</p><button class="primary">Publish review</button></form>`,
  );
  document.querySelector('#postform').onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    try {
      await api('posts', {
        film: document.querySelector('#postfilm').value,
        body: document.querySelector('#postbody').value,
        rating: Number(document.querySelector('#postrating').value),
        spoiler: document.querySelector('#postspoiler').checked,
      });
      dialog.close();
      if (page() === 'community') renderCommunity();
      else render();
      toast('Your review is live');
    } catch (err) {
      report(err);
      e.submitter.disabled = false;
    }
  };
}
async function deletePost(id) {
  show(
    '<h2>Delete this review?</h2><p>Its comments and likes will also be removed.</p><button id="deleteReview">Delete review</button>',
  );
  document.querySelector('#deleteReview').onclick = async () => {
    try {
      await api('delete-post', { id });
      dialog.close();
      renderCommunity();
    } catch (e) {
      report(e);
    }
  };
}
async function commentsFor(id) {
  const owner = account?.id;
  show(
    '<section id="commentDialogContent"><h2>The conversation</h2><p role="status">Loading comments…</p></section>',
  );
  const view = dialog.querySelector('#commentDialogContent');
  const current = () =>
    dialog.open && view?.isConnected && dialog.contains(view) && account?.id === owner;
  try {
    const data = await api('comments/' + id);
    if (!current()) return false;
    view.innerHTML = `<h2>The conversation</h2>${data.comments.length ? data.comments.map((comment) => `<article class="comment"><a href="#member/${encodeURIComponent(comment.user_id || '')}" onclick="dialog.close()">${esc(comment.name)}</a><p>${esc(comment.body)}</p><small>${reviewDate(comment.created)}</small></article>`).join('') : '<p>No comments yet. Start the conversation.</p>'}${account ? '<form id="commentform"><label for="commentbody">Your comment</label><textarea id="commentbody" required maxlength="1000"></textarea><p id="commentError" role="alert"></p><button class="primary">Post comment</button></form>' : '<button class="primary" onclick="signIn()">Sign in to comment</button>'}`;
    if (account)
      view.querySelector('#commentform').onsubmit = async (event) => {
        event.preventDefault();
        if (!current()) return;
        const button = event.submitter,
          field = view.querySelector('#commentbody');
        button.disabled = true;
        field.disabled = true;
        try {
          await api('comment', { id, body: view.querySelector('#commentbody').value });
          if (!current()) return;
          if (await commentsFor(id)) render();
        } catch (error) {
          if (current()) {
            view.querySelector('#commentError').textContent = error.message;
            button.disabled = false;
            field.disabled = false;
          }
        }
      };
    return true;
  } catch (error) {
    if (current())
      view.innerHTML = '<h2>Comments unavailable</h2><p>' + esc(error.message) + '</p>';
    return false;
  }
}

function addMovie(m) {
  const found = films.find((f) => f?.tmdb === m.id);
  if (found) return found;
  const f = {
    id: films.length,
    tmdb: m.id,
    title: m.title,
    year: Number((m.release_date || '').slice(0, 4)) || 'TBA',
    minutes: m.runtime || 0,
    director: '',
    genre: m.genres?.[0]?.name || 'Film',
    mood: 'All films',
    image: m.poster_path ? 'https://image.tmdb.org/t/p/w500' + m.poster_path : '',
    backdrop: m.backdrop_path || null,
    synopsis: m.overview || 'No synopsis available.',
  };
  films.push(f);
  return f;
}
const originalCard = card;
card = function (f) {
  return originalCard(f).replace('>0 min<', '>Runtime pending<');
};
detail = async function (id) {
  const f = films[id];
  if (f.tmdb && !f.loaded) {
    show('<div class="loading">Opening the film…</div>');
    try {
      const m = await api('movie/' + f.tmdb);
      f.minutes = m.runtime || 0;
      f.director =
        m.credits?.crew?.find((c) => c.job === 'Director')?.name || 'Director unavailable';
      f.genre = m.genres?.[0]?.name || 'Film';
      f.loaded = true;
    } catch (e) {
      report(e);
    }
  }
  baseDetail(id);
};
let collectionRevision = 0,
  collectionPending = null;
function notifyCollectionSave(status, message = '') {
  try {
    window.JebaCollectionStatus?.(status, message);
  } catch {}
}
function queueCollectionSnapshot(owner, snapshot) {
  const revision = ++collectionRevision,
    rewardKey = JSON.stringify([snapshot.diary, snapshot.lists]);
  collectionPending = { owner, snapshot, revision, rewardKey, failed: false, message: '' };
  notifyCollectionSave('saving');
  cloudQueue = cloudQueue
    .catch(() => {})
    .then(async () => {
      if (
        account?.id !== owner ||
        !accountReady ||
        (revision !== collectionRevision && collectionPending?.rewardKey === rewardKey)
      ) {
        if (collectionPending?.revision === revision) {
          collectionPending = null;
          notifyCollectionSave('idle');
        }
        return;
      }
      try {
        await api('collection', snapshot, owner);
        if (account?.id === owner && collectionPending?.revision === revision) {
          collectionPending = null;
          notifyCollectionSave('saved');
        }
      } catch (error) {
        if (account?.id === owner && collectionPending?.revision === revision) {
          collectionPending.failed = true;
          collectionPending.message = error.message || 'Please try again.';
          notifyCollectionSave('error', collectionPending.message);
        } else if (collectionPending?.revision === revision) {
          collectionPending = null;
          notifyCollectionSave('idle');
        }
      }
    });
  return true;
}
save = function () {
  if (!account || !accountReady) return false;
  return queueCollectionSnapshot(account.id, JSON.parse(JSON.stringify(syncPayload())));
};
window.retryJebaCollection = function () {
  const pending = collectionPending;
  if (!pending?.failed || !accountReady || account?.id !== pending.owner) return false;
  return queueCollectionSnapshot(pending.owner, pending.snapshot);
};
window.jebaCollectionSaveStatus = () => ({
  status: collectionPending ? (collectionPending.failed ? 'error' : 'saving') : 'idle',
  message: collectionPending?.message || '',
});
installCache(localSnapshot.filmCache);
document.querySelector('#search').placeholder = 'Search films…';
document.querySelector('#search').oninput = function () {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  const q = this.value.trim(),
    version = ++searchVersion;
  if (!q) {
    render();
    return;
  }
  if (q.length < 2) {
    main.innerHTML = '<div class="empty">Type at least two characters to search.</div>';
    return;
  }
  main.innerHTML =
    heading('Searching films', 'LIVE FILM SEARCH') +
    '<div class="loading">Looking for matching films…</div>';
  searchTimer = setTimeout(async () => {
    searchAbort = new AbortController();
    try {
      const r = await fetch('/api/search?q=' + encodeURIComponent(q), {
        signal: searchAbort.signal,
      });
      const data = await r.json();
      if (version !== searchVersion) return;
      if (!r.ok) throw Error(data.error || 'Search unavailable');
      const found = data.results.map(addMovie);
      main.innerHTML =
        heading('Search results', `${data.total_results || 0} MATCHES · FIRST ${found.length}`) +
        grid(found);
    } catch (e) {
      if (e.name === 'AbortError' || version !== searchVersion) return;
      main.innerHTML =
        heading('Search unavailable') +
        `<div class="empty">${esc(e.message)}<br>Try another search in a moment.</div>`;
    }
  }, 320);
};
const accountLink = document.createElement('button');
accountLink.className = 'account-link';
accountLink.textContent = 'Sign in';
accountLink.onclick = () => (account ? (location.hash = 'account') : signIn());
document.querySelector('header').append(accountLink);
document.querySelector('footer small').innerHTML =
  'Credits · Film data: <a href="https://www.themoviedb.org/" target="_blank" rel="noopener"><img src="assets/tmdb.svg" alt="TMDB" style="width:72px;height:auto;vertical-align:middle"></a> · This product uses the TMDB API but is not endorsed or certified by TMDB.';
window.addEventListener('hashchange', () => {
  searchVersion++;
  searchAbort?.abort();
  clearTimeout(searchTimer);
});
bootAccount();
render();
